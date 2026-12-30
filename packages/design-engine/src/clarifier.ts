import {
  ClarificationAnswerSchema,
  ErrorCategory,
  ErrorCode,
  UIForgeError,
  type ClarificationAnswer,
  type ClarificationDecision,
  type ClarificationQuestion,
  type MissingDetail,
  type ProductCategoryEnum,
  type ProjectAnalysisResult,
  type RequirementConflict,
  type RequirementIntelligenceContent,
  type SecurityFlag,
} from '@uiforge/contracts';
import type { ExtractedDimensions } from './extractor.js';
import { sanitizeUntrustedText } from './normalizer.js';

/**
 * A DEFERRED or REJECTED decision is resolved ONLY by an explicit CONFIRMED decision
 * that either explicitly supersedes it (`supersedesDecisionId === decision.id`) OR resolves
 * the exact same non-empty `questionId` in a strictly later revision (`later.revision > decision.revision`).
 * Revision-number advancement alone, unrelated confirmed decisions, or missing questionIds
 * (`undefined === undefined`) NEVER resolve a deferred or rejected decision.
 */
export function isDecisionUnresolved(
  decision: ClarificationDecision,
  decisions: ClarificationDecision[],
): boolean {
  return !decisions.some((later) => {
    if (later.status !== 'CONFIRMED') return false;
    if (later.supersedesDecisionId && later.supersedesDecisionId === decision.id) {
      return true;
    }
    return Boolean(
      decision.questionId &&
      later.questionId === decision.questionId &&
      later.revision > decision.revision,
    );
  });
}

/**
 * Topics where UIForge MUST NEVER invent a low-risk assumption (Phase 07.2 guardrail).
 * Ambiguities in these areas stay BLOCKING / explicit clarification items.
 */
const HIGH_RISK_ASSUMPTION_REGEX =
  /\b(?:payment|checkout|billing|stripe|credit\s+card|security\s+permission|rbac|auth(?:entication)?|login|pii|hipaa|pci|sensitive\s+data|framework\s+migration|database\s+migration|delete\s+data)\b/i;

export function isHighRiskAssumptionTopic(statement: string): boolean {
  return HIGH_RISK_ASSUMPTION_REGEX.test(statement);
}

export function normalizeQuestionKey(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

export interface SanitizedAnswersResult {
  answers: ClarificationAnswer[];
  securityFlags: SecurityFlag[];
}

export const MAX_CLARIFICATION_ANSWERS = 100;

/**
 * Validates and sanitizes untrusted clarification answers before they enter
 * decision state or dimension extraction.
 */
export function sanitizeClarificationAnswers(rawAnswers?: unknown): SanitizedAnswersResult {
  if (rawAnswers === undefined) {
    return { answers: [], securityFlags: [] };
  }
  if (!Array.isArray(rawAnswers)) {
    throw new UIForgeError({
      code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
      category: ErrorCategory.VALIDATION,
      message: 'clarificationAnswers must be an array.',
    });
  }
  if (rawAnswers.length > MAX_CLARIFICATION_ANSWERS) {
    throw new UIForgeError({
      code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
      category: ErrorCategory.VALIDATION,
      message: `clarificationAnswers exceeds maximum allowed count (${MAX_CLARIFICATION_ANSWERS}).`,
    });
  }

  const answers: ClarificationAnswer[] = [];
  const securityFlags: SecurityFlag[] = [];
  const seenByQuestionId = new Map<string, string>();

  for (let i = 0; i < rawAnswers.length; i++) {
    const parsed = ClarificationAnswerSchema.safeParse(rawAnswers[i]);
    if (!parsed.success) {
      throw new UIForgeError({
        code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
        category: ErrorCategory.VALIDATION,
        message: `Clarification answer at index ${i} failed schema validation.`,
        fieldErrors: parsed.error.issues.map((issue) => ({
          path: `[${i}].${issue.path.join('.')}`,
          issue: issue.message,
        })),
      });
    }

    const ans = parsed.data;
    const cleanedAnswer = sanitizeUntrustedText(ans.answer, 'USER_INPUT');
    securityFlags.push(...cleanedAnswer.flags);

    let cleanedOption: string | undefined;
    if (ans.selectedOption) {
      const optRes = sanitizeUntrustedText(ans.selectedOption, 'USER_INPUT');
      securityFlags.push(...optRes.flags);
      cleanedOption = optRes.sanitized || undefined;
    }

    const cleanedPages = ans.affectedPages
      ?.map((p) => {
        const res = sanitizeUntrustedText(p, 'USER_INPUT');
        securityFlags.push(...res.flags);
        return res.sanitized;
      })
      .filter((p) => p.length > 0);

    const finalText = cleanedAnswer.sanitized || cleanedOption || '';
    if (!finalText) {
      continue;
    }

    const dedupeSig = normalizeQuestionKey(
      `${ans.action}|${ans.selectedOption ?? ''}|${finalText}`,
    );
    const priorSig = seenByQuestionId.get(ans.questionId);
    if (priorSig !== undefined) {
      if (priorSig === dedupeSig) continue;
      throw new UIForgeError({
        code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
        category: ErrorCategory.VALIDATION,
        message: `Conflicting duplicate clarification answers provided for '${ans.questionId}' in the same turn.`,
      });
    }
    seenByQuestionId.set(ans.questionId, dedupeSig);

    answers.push({
      ...ans,
      answer: finalText,
      selectedOption: cleanedOption,
      affectedPages: cleanedPages,
    });
  }

  return { answers, securityFlags };
}

export interface ClarificationApplicationState {
  decisions: ClarificationDecision[];
  resolvedConflictSummaries: Set<string>;
  resolvedConflictIds: Set<string>;
  resolvedConflictCategories: Set<string>;
  answeredQuestionKeys: Set<string>;
  deferredQuestionKeys: Set<string>;
  resolvedDimensions: Set<string>;
  suppressedTechProhibitions: Set<string>;
  suppressedTechRequirements: Set<string>;
  suppressedFunctionalReqIds: Set<string>;
  resolvedAmbiguousPhrases: Set<string>;
  questionHistoryByKey: Map<string, string>;
}

const DOMAIN_ANSWER_PATTERNS: Array<{ category: ProductCategoryEnum; regex: RegExp }> = [
  {
    category: 'ecommerce',
    regex: /\b(?:e-?commerce|online\s+store|shop|retail|clothing|storefront)\b/i,
  },
  { category: 'enterprise-saas', regex: /\b(?:enterprise\s+saas|saas|b2b\s+platform)\b/i },
  { category: 'fintech', regex: /\b(?:fintech|banking|finance|ledger)\b/i },
  { category: 'healthcare', regex: /\b(?:healthcare|clinic|medical|patient)\b/i },
  { category: 'education', regex: /\b(?:education|lms|course|learning)\b/i },
  { category: 'developer-tools', regex: /\b(?:developer\s+tool|devtool|api\s+docs|sdk|cli)\b/i },
  { category: 'dashboards', regex: /\b(?:dashboard|analytics)\b/i },
  { category: 'administration', regex: /\b(?:admin\s+panel|back-?office|administration)\b/i },
  { category: 'portfolio', regex: /\b(?:portfolio|personal\s+site)\b/i },
  { category: 'editorial', regex: /\b(?:editorial|blog|magazine|publication)\b/i },
  { category: 'marketplace', regex: /\b(?:marketplace|multi-?vendor)\b/i },
  {
    category: 'business-website',
    regex: /\b(?:business\s+website|corporate|company\s+site|brochure)\b/i,
  },
];

function routeHintForPage(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (!slug || slug === 'home' || slug === 'landing') return '/';
  return `/${slug}`;
}

function parsePageListFromText(text: string): string[] {
  return Array.from(
    new Set(
      text
        .split(/[,;\n|]+|\s+\band\b\s+/i)
        .map((s) =>
          s
            .replace(/^\s*(?:\d+[.)]\s+|[-*•]\s+)?/, '')
            .replace(/^\s*(?:pages?|routes?|include|only)\s*[:\s]\s*/i, '')
            .replace(/^\s*(?:and|or)\s+/i, '')
            .replace(/[.!]+$/, '')
            .trim(),
        )
        .filter((s) => s.length >= 2 && s.length <= 60 && !/\b(?:and|or)\s*$/i.test(s)),
    ),
  );
}

/**
 * Rehydrates prior confirmed/superseded decisions & question IDs from previousResult,
 * then applies incoming clarification answers and explicit corrections deterministically.
 */
export function applyClarificationAnswers(
  dims: ExtractedDimensions,
  answers: ClarificationAnswer[],
  revision: number,
  previousResult?: RequirementIntelligenceContent,
  projectAnalysis?: ProjectAnalysisResult,
): ClarificationApplicationState {
  const state: ClarificationApplicationState = {
    decisions: previousResult?.decisions ? previousResult.decisions.map((d) => ({ ...d })) : [],
    resolvedConflictSummaries: new Set(),
    resolvedConflictIds: new Set(),
    resolvedConflictCategories: new Set(),
    answeredQuestionKeys: new Set(),
    deferredQuestionKeys: new Set(),
    resolvedDimensions: new Set(),
    suppressedTechProhibitions: new Set(),
    suppressedTechRequirements: new Set(),
    suppressedFunctionalReqIds: new Set(),
    resolvedAmbiguousPhrases: new Set(),
    questionHistoryByKey: new Map(),
  };

  // Preserve stable CLR-* IDs for previously emitted questions
  for (const prevQ of previousResult?.clarificationQuestions ?? []) {
    state.questionHistoryByKey.set(normalizeQuestionKey(prevQ.question), prevQ.id);
    if (prevQ.status === 'ANSWERED') {
      state.answeredQuestionKeys.add(normalizeQuestionKey(prevQ.question));
    } else if (prevQ.status === 'DEFERRED') {
      state.deferredQuestionKeys.add(normalizeQuestionKey(prevQ.question));
    }
  }

  // Reapply active confirmed decisions from previous revisions so unrelated confirmations persist
  for (const dec of state.decisions) {
    if (dec.status !== 'CONFIRMED') continue;
    const prevQ = previousResult?.clarificationQuestions.find((q) => q.id === dec.questionId);
    if (prevQ) {
      state.answeredQuestionKeys.add(normalizeQuestionKey(prevQ.question));
    }
    for (const reqId of dec.affectedRequirementIds) {
      if (reqId.startsWith('CNF-')) state.resolvedConflictIds.add(reqId);
    }
    applyConfirmedDecisionSideEffects(
      dec.value,
      dec.affectedRequirementIds,
      dims,
      state,
      projectAnalysis,
    );
  }

  const nextDecisionId = (): string => `DEC-${String(state.decisions.length + 1).padStart(2, '0')}`;

  for (const ans of answers) {
    const matchedQuestion = previousResult?.clarificationQuestions.find(
      (q) => q.id === ans.questionId,
    );
    const priorDecisionForQuestion = state.decisions.find(
      (d) => d.questionId === ans.questionId && d.status === 'CONFIRMED',
    );
    const anyPriorDecision = state.decisions.find((d) => d.questionId === ans.questionId);
    if (previousResult && !matchedQuestion && !anyPriorDecision && !ans.supersedesRequirementId) {
      throw new UIForgeError({
        code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
        category: ErrorCategory.VALIDATION,
        message: `Unknown clarification questionId '${ans.questionId}' for supplied previousResult.`,
        remediationHint:
          'Provide a questionId from previousResult.clarificationQuestions/decisions or specify supersedesRequirementId.',
      });
    }
    const combinedValue = ans.selectedOption ? `${ans.selectedOption} (${ans.answer})` : ans.answer;
    const affected = matchedQuestion?.affectedRequirements
      ? [...matchedQuestion.affectedRequirements]
      : priorDecisionForQuestion
        ? [...priorDecisionForQuestion.affectedRequirementIds]
        : anyPriorDecision
          ? [...anyPriorDecision.affectedRequirementIds]
          : ans.supersedesRequirementId
            ? [ans.supersedesRequirementId]
            : ['general'];

    // Explicit answer/correction/confirmation supersedes prior active, deferred, or rejected
    // decisions on the same question or requirement and preserves revision provenance.
    let supersededId: string | undefined;
    if (
      ans.action === 'CORRECT' ||
      ans.action === 'ANSWER' ||
      ans.action === 'CONFIRM_ASSUMPTION'
    ) {
      for (const existing of state.decisions) {
        if (
          existing.status !== 'CONFIRMED' &&
          existing.status !== 'DEFERRED' &&
          existing.status !== 'REJECTED'
        ) {
          continue;
        }
        const matchesQuestion = existing.questionId && existing.questionId === ans.questionId;
        const matchesReq =
          ans.supersedesRequirementId &&
          existing.affectedRequirementIds.includes(ans.supersedesRequirementId);
        if (matchesQuestion || matchesReq) {
          existing.status = 'SUPERSEDED';
          supersededId = existing.id;
        }
      }
    }

    if (ans.action === 'DEFER') {
      // Re-deferring a previously confirmed question supersedes that confirmation.
      for (const existing of state.decisions) {
        if (existing.status === 'CONFIRMED' && existing.questionId === ans.questionId) {
          existing.status = 'SUPERSEDED';
          supersededId = existing.id;
        }
      }
      state.decisions.push({
        id: nextDecisionId(),
        questionId: ans.questionId,
        summary: matchedQuestion
          ? `Deferred: ${matchedQuestion.question}`
          : `Deferred clarification ${ans.questionId}`,
        value: combinedValue,
        status: 'DEFERRED',
        revision,
        origin: 'USER_PREFERENCE',
        supersedesDecisionId: supersededId,
        affectedRequirementIds: affected,
        rationale: 'User explicitly deferred decision; item remains unresolved.',
      });
      if (matchedQuestion) {
        state.answeredQuestionKeys.delete(normalizeQuestionKey(matchedQuestion.question));
        state.deferredQuestionKeys.add(normalizeQuestionKey(matchedQuestion.question));
      }
      continue;
    }

    if (ans.action === 'REJECT_ASSUMPTION') {
      for (const existing of state.decisions) {
        if (existing.status === 'CONFIRMED' && existing.questionId === ans.questionId) {
          existing.status = 'SUPERSEDED';
          supersededId = existing.id;
        }
      }
      state.decisions.push({
        id: nextDecisionId(),
        questionId: ans.questionId,
        summary: matchedQuestion
          ? `Rejected assumption for: ${matchedQuestion.question}`
          : `Rejected assumption (${ans.questionId})`,
        value: combinedValue,
        status: 'REJECTED',
        revision,
        origin: 'EXPLICIT_USER_REQUIREMENT',
        supersedesDecisionId: supersededId,
        affectedRequirementIds: affected,
        rationale: 'User rejected the proposed low-risk assumption; clarification stays open.',
      });
      if (matchedQuestion) {
        state.answeredQuestionKeys.delete(normalizeQuestionKey(matchedQuestion.question));
      }
      continue;
    }

    const decision: ClarificationDecision = {
      id: nextDecisionId(),
      questionId: ans.questionId,
      summary: matchedQuestion
        ? `Confirmed decision for ${ans.questionId}: ${matchedQuestion.affectedRequirements[0] ?? 'scope'}`
        : `User decision for ${ans.questionId}`,
      value: combinedValue,
      status: 'CONFIRMED',
      revision,
      origin: 'EXPLICIT_USER_REQUIREMENT',
      supersedesDecisionId: supersededId,
      affectedRequirementIds: affected,
      rationale:
        ans.action === 'CONFIRM_ASSUMPTION'
          ? 'User explicitly confirmed proposed low-risk assumption.'
          : supersededId
            ? `Explicit user correction superseding ${supersededId}.`
            : 'Explicit user clarification answer.',
    };
    state.decisions.push(decision);

    if (matchedQuestion) {
      state.answeredQuestionKeys.add(normalizeQuestionKey(matchedQuestion.question));
      state.deferredQuestionKeys.delete(normalizeQuestionKey(matchedQuestion.question));
      for (const reqId of matchedQuestion.affectedRequirements) {
        if (reqId.startsWith('CNF-')) {
          state.resolvedConflictIds.add(reqId);
          const prevConflict = previousResult?.conflicts.find((c) => c.id === reqId);
          if (prevConflict) {
            state.resolvedConflictSummaries.add(normalizeQuestionKey(prevConflict.summary));
          }
        }
      }
    }

    const replacePages = ans.action === 'CORRECT';
    const hasExplicitAffectedPages = Boolean(ans.affectedPages?.length);
    if (ans.affectedPages?.length) {
      applyConfirmedPages(dims, ans.affectedPages, ans.questionId, replacePages);
      state.resolvedDimensions.add('pages');
    }

    applyConfirmedDecisionSideEffects(
      combinedValue,
      affected,
      dims,
      state,
      projectAnalysis,
      ans.questionId,
      replacePages,
      hasExplicitAffectedPages,
    );
  }

  return state;
}

function applyConfirmedPages(
  dims: ExtractedDimensions,
  pageNames: string[],
  sourceRef: string,
  replaceConfirmed = false,
): void {
  const normalizedSet = new Set(pageNames.map((p) => p.toLowerCase()));
  // Keep explicitly stated/confirmed pages unless this is an explicit CORRECT replacement;
  // remove unapproved proposals not chosen and preserve OUT_OF_SCOPE / EXISTING_PROJECT_FACT entries.
  dims.pages.items = dims.pages.items.filter((p) => {
    if (p.classification === 'RECOMMENDED') {
      return normalizedSet.has(p.name.toLowerCase());
    }
    if (
      replaceConfirmed &&
      p.classification === 'REQUIRED' &&
      p.origin === 'EXPLICIT_USER_REQUIREMENT'
    ) {
      return normalizedSet.has(p.name.toLowerCase());
    }
    return true;
  });

  for (const name of pageNames) {
    const existing = dims.pages.items.find((p) => p.name.toLowerCase() === name.toLowerCase());
    if (existing) {
      existing.classification = 'REQUIRED';
      existing.origin = 'EXPLICIT_USER_REQUIREMENT';
      existing.approvalStatus = 'CONFIRMED';
      existing.confidence = 'HIGH';
      existing.sourceEvidence = `clarification:${sourceRef}`;
    } else {
      dims.pages.items.push({
        id: `PAGE-${dims.pages.items.length + 1}`,
        name,
        routeHint: routeHintForPage(name),
        purpose: `${name} page confirmed during clarification.`,
        classification: 'REQUIRED',
        pageMode: /\[|:id|detail/i.test(name) ? 'dynamic' : 'unknown',
        requiredContent: [`Core ${name} content`],
        keyActions: [`Review ${name} content`],
        dependencies: [],
        navigationPlacement: /home|landing|catalog|products|lookbook|pricing/i.test(name)
          ? 'primary'
          : /contact|policy|privacy|terms/i.test(name)
            ? 'footer'
            : 'contextual',
        roles: [],
        origin: 'EXPLICIT_USER_REQUIREMENT',
        confidence: 'HIGH',
        approvalStatus: 'CONFIRMED',
        sourceEvidence: `clarification:${sourceRef}`,
      });
    }
  }
  dims.pages.status = 'STATED';
}

function applyConfirmedDecisionSideEffects(
  answerText: string,
  affected: string[],
  dims: ExtractedDimensions,
  state: ClarificationApplicationState,
  projectAnalysis?: ProjectAnalysisResult,
  sourceRef = 'decision',
  replaceConfirmedPages = false,
  skipPageTextParse = false,
): void {
  const lower = answerText.toLowerCase();
  const primary = affected[0] ?? '';

  // Product category / ecommerce checkout vs showcase resolution
  if (primary === 'productCategory' || affected.includes('productCategory')) {
    if (
      /\b(?:showcase|catalog|brochure|inquiry|no\s+(?:online\s+)?checkout|no\s+payments?|without\s+payments?)\b/i.test(
        lower,
      )
    ) {
      dims.productCategory.unresolvedAmbiguity = undefined;
      dims.productCategory.confidence = 'HIGH';
      dims.productCategory.origin = 'EXPLICIT_USER_REQUIREMENT';
      dims.pages.items = dims.pages.items.filter(
        (p) => !(p.classification === 'RECOMMENDED' && /cart|checkout/i.test(p.name)),
      );
      state.suppressedFunctionalReqIds.add('REQ-CART');
      state.suppressedFunctionalReqIds.add('REQ-PAY');
      state.resolvedDimensions.add('productCategory');
      state.resolvedAmbiguousPhrases.add(dims.productCategory.primary);
    } else if (
      /\b(?:checkout|transactional|full\s+e-?commerce|cart\s+and\s+checkout|online\s+payments?|hybrid)\b/i.test(
        lower,
      )
    ) {
      dims.productCategory.unresolvedAmbiguity = undefined;
      dims.productCategory.confidence = 'HIGH';
      dims.productCategory.origin = 'EXPLICIT_USER_REQUIREMENT';
      state.suppressedFunctionalReqIds.delete('REQ-CART');
      state.suppressedFunctionalReqIds.delete('REQ-PAY');
      state.suppressedFunctionalReqIds.add('REQ-CART-OFF');
      state.suppressedFunctionalReqIds.add('REQ-PAY-OFF');
      if (!dims.functionalRequirements.some((r) => r.id === 'REQ-CART')) {
        dims.functionalRequirements.push({
          id: 'REQ-CART',
          title: 'Shopping cart and checkout flow',
          description: 'Allow users to add selected items to a cart and complete checkout.',
          actor: 'Shopper',
          expectedBehavior:
            'Cart updates quantities, calculates totals, and transitions to checkout.',
          category: 'commerce',
          priority: 'MANDATORY',
          dependencies: [],
          constraints: [
            'Payment provider integration must be confirmed separately before live billing.',
          ],
          acceptanceCriteria: [
            'Users can add, update quantity, and remove items from cart with visible totals.',
            'Empty cart renders clear guidance back to catalog.',
          ],
          origin: 'EXPLICIT_USER_REQUIREMENT',
          confidence: 'HIGH',
          approvalStatus: 'CONFIRMED',
          sourceEvidence: `clarification:${sourceRef}`,
        });
      }
      state.resolvedDimensions.add('productCategory');
      state.resolvedAmbiguousPhrases.add(dims.productCategory.primary);
    } else {
      for (const dom of DOMAIN_ANSWER_PATTERNS) {
        if (dom.regex.test(lower)) {
          dims.productCategory.primary = dom.category;
          dims.productCategory.unresolvedAmbiguity = undefined;
          dims.productCategory.confidence = 'HIGH';
          dims.productCategory.origin = 'EXPLICIT_USER_REQUIREMENT';
          state.resolvedDimensions.add('productCategory');
          state.resolvedAmbiguousPhrases.add('unknown');
          break;
        }
      }
    }
  }

  // Target audience resolution
  if (primary === 'targetAudience' || affected.includes('targetAudience')) {
    const cleanAud = answerText.trim();
    if (cleanAud.length > 0) {
      dims.targetAudience.primaryUsers = [
        {
          id: 'AUD-1',
          value: cleanAud,
          origin: 'EXPLICIT_USER_REQUIREMENT',
          priority: 'MANDATORY',
          confidence: 'HIGH',
          approvalStatus: 'CONFIRMED',
          sourceEvidence: `clarification:${sourceRef}`,
        },
      ];
      dims.targetAudience.status = 'STATED';
      if (/\bb2b|business\s+buyers?|teams?|enterprise\b/i.test(lower)) {
        dims.targetAudience.segmentType = 'B2B';
      } else if (/\binternal|staff|employees?\b/i.test(lower)) {
        dims.targetAudience.segmentType = 'INTERNAL';
      } else if (/\bconsumer|shopper|b2c|customer|student|patient\b/i.test(lower)) {
        dims.targetAudience.segmentType = 'B2C';
      }
      if (/\bdeveloper|engineer|technical\b/i.test(lower)) {
        dims.targetAudience.technicalFamiliarity = 'TECHNICAL';
      } else if (/\bbeginner|non-?technical\b/i.test(lower)) {
        dims.targetAudience.technicalFamiliarity = 'BEGINNER';
      }
      state.resolvedDimensions.add('targetAudience');
    }
  }

  // Pages resolution (supports explicit CORRECT replacement even when status is already STATED)
  if (
    primary === 'pages' &&
    !skipPageTextParse &&
    (dims.pages.status !== 'STATED' || replaceConfirmedPages)
  ) {
    const parsedPages = parsePageListFromText(answerText);
    if (parsedPages.length > 0) {
      applyConfirmedPages(dims, parsedPages, sourceRef, replaceConfirmedPages);
      state.resolvedDimensions.add('pages');
    }
  }

  // Visual theme resolution (explicit answer or correction supersedes earlier themeMode)
  if (primary === 'visualPreferences' || affected.includes('visualPreferences')) {
    const themeText = lower.replace(
      /\b(?:instead\s+of|rather\s+than|not|no|replace)\s+(?:a\s+|the\s+)?(?:light|dark)(?:\s+(?:theme|mode))?\b/gi,
      '',
    );
    if (/\bdual|both|toggle|light\s+and\s+dark\b/i.test(themeText)) {
      dims.visualPreferences.themeMode = 'DUAL';
      dims.visualPreferences.status = 'STATED';
      state.resolvedDimensions.add('visualPreferences');
    } else if (/\bdark(?:\s+theme|\s+mode|-only)?\b/i.test(themeText)) {
      dims.visualPreferences.themeMode = 'DARK';
      dims.visualPreferences.status = 'STATED';
      state.resolvedDimensions.add('visualPreferences');
    } else if (/\blight(?:\s+theme|\s+mode)?\b/i.test(themeText)) {
      dims.visualPreferences.themeMode = 'LIGHT';
      dims.visualPreferences.status = 'STATED';
      state.resolvedDimensions.add('visualPreferences');
    } else if (/\bsystem\b/i.test(themeText)) {
      dims.visualPreferences.themeMode = 'SYSTEM';
      dims.visualPreferences.status = 'STATED';
      state.resolvedDimensions.add('visualPreferences');
    }
  }

  // Content assets resolution
  if (affected.some((a) => a.startsWith('CNT-')) || primary === 'contentRequirements') {
    const isPlaceholder = /\bplaceholder|temporar/i.test(lower);
    const isProvided = /\bsupply|provided?|will\s+provide|have\s+(?:the\s+)?assets?\b/i.test(lower);
    if (isPlaceholder || isProvided) {
      for (const item of dims.contentRequirements.items) {
        if (item.classification === 'REQUIRED_BUT_MISSING') {
          item.classification = isPlaceholder ? 'PLACEHOLDER_ALLOWED' : 'PROVIDED';
          item.confidence = 'HIGH';
          item.origin = 'EXPLICIT_USER_REQUIREMENT';
          item.sourceEvidence = `clarification:${sourceRef}`;
        }
      }
      dims.contentRequirements.status = 'STATED';
      state.resolvedDimensions.add('contentRequirements');
    }
  }

  // Brownfield / technology / scope / security / design conflict resolution
  if (
    primary.startsWith('CNF-') ||
    affected.includes('BROWNFIELD_CONSTRAINT') ||
    affected.includes('TECHNOLOGY') ||
    affected.includes('SECURITY') ||
    affected.includes('SCOPE') ||
    affected.includes('DESIGN')
  ) {
    const existingFw = projectAnalysis?.analysis.projectIdentity.framework.name;
    if (existingFw && /\b(?:keep|stay|use\s+existing|preserve)\b/i.test(lower)) {
      const fwKey = existingFw.replace('-vite', '');
      state.suppressedTechProhibitions.add(fwKey);
      for (const req of dims.technologyRestrictions.items) {
        if (req.status === 'USER_REQUIRED' && req.area === 'framework') {
          const tLower = req.technology.toLowerCase();
          if (!tLower.includes(fwKey)) {
            state.suppressedTechRequirements.add(tLower);
          }
        }
      }
    }
    if (
      projectAnalysis?.analysis.architecture.styling.primaryEngine === 'tailwind' &&
      /\b(?:keep|stay|preserve).*tailwind|tailwind.*(?:keep|preserve)\b/i.test(lower)
    ) {
      state.suppressedTechProhibitions.add('tailwind');
    }
    if (/\b(?:allow|permit)\s+external\b/i.test(lower)) {
      state.suppressedTechProhibitions.add('external dependencies');
    }
    if (/\b(?:remove|drop)\s+vue\b/i.test(lower)) {
      state.suppressedTechRequirements.add('vue');
    }
    if (/\btypescript.*(?:acceptable|ok|allowed)\b/i.test(lower)) {
      state.suppressedTechProhibitions.add('javascript');
      state.resolvedConflictCategories.add('TECHNOLOGY');
    }
    if (/\b(?:require|enable|include|add)\s+auth(?:entication)?\b/i.test(lower)) {
      state.resolvedConflictCategories.add('SECURITY');
      state.suppressedFunctionalReqIds.add('REQ-AUTH-OFF');
      if (!dims.functionalRequirements.some((r) => r.id === 'REQ-AUTH')) {
        dims.functionalRequirements.push({
          id: 'REQ-AUTH',
          title: 'User authentication and access flow',
          description: 'Protect private user accounts with explicit authentication.',
          actor: 'Registered user',
          expectedBehavior: 'Users authenticate before accessing protected views.',
          category: 'security',
          priority: 'MANDATORY',
          dependencies: [],
          constraints: ['Identity provider and session policy require explicit confirmation.'],
          acceptanceCriteria: ['Protected views deny unauthenticated access cleanly.'],
          origin: 'EXPLICIT_USER_REQUIREMENT',
          confidence: 'HIGH',
          approvalStatus: 'CONFIRMED',
          sourceEvidence: `clarification:${sourceRef}`,
        });
      }
    } else if (/\bno\s+private\s+(?:user\s+)?accounts?|drop\s+accounts?\b/i.test(lower)) {
      state.suppressedFunctionalReqIds.add('REQ-AUTH');
      state.resolvedConflictCategories.add('SECURITY');
    }
    if (/\b(?:preserve|keep)\s+existing\s+layout|authorize\s+full\s+redesign\b/i.test(lower)) {
      state.resolvedConflictCategories.add('SCOPE');
    }
    if (/\bprogressive\s+disclosure|prioritize\s+dense\b/i.test(lower)) {
      state.resolvedConflictCategories.add('DESIGN');
    }
    if (/\bdark-?only\b/i.test(lower)) {
      dims.visualPreferences.themeMode = 'DARK';
    } else if (/\bdual|both\s+themes?\b/i.test(lower)) {
      dims.visualPreferences.themeMode = 'DUAL';
    } else if (/\blight\s+theme\b/i.test(lower)) {
      dims.visualPreferences.themeMode = 'LIGHT';
    }
  }
}

/**
 * Adds human-readable consequences and concrete resolution options to every detected conflict.
 */
export function enrichConflict(
  c: Omit<RequirementConflict, 'id'>,
): Omit<RequirementConflict, 'id'> {
  const consequencesByCategory: Record<RequirementConflict['category'], string> = {
    TECHNOLOGY:
      'Implementation cannot satisfy incompatible runtime, framework, or dependency rules simultaneously; build or policy gates will fail.',
    SCOPE:
      'Unclear change boundaries risk overwriting preserved layouts or delivering incomplete redesign scope.',
    DESIGN:
      'Conflicting visual constraints produce inconsistent token/layout decisions and rework during review.',
    SECURITY:
      'Implementing private data views without authentication exposes protected user information.',
    BROWNFIELD_CONSTRAINT:
      'Violates verified Phase 06 repository architecture and risks destructive migration or broken builds.',
  };

  return {
    ...c,
    consequences: c.consequences ?? consequencesByCategory[c.category],
    resolutionOptions: c.resolutionOptions ?? [
      `Keep "${c.leftRequirement}" and revise/drop "${c.rightRequirement}"`,
      `Keep "${c.rightRequirement}" and revise/drop "${c.leftRequirement}"`,
      'Split into separate phases or routes with explicit approval boundaries',
    ],
  };
}

/**
 * Classifies missing critical details across all 7 required domains:
 * functionality, workflow, architecture, content, accessibility, security, implementation.
 */
export function classifyMissingDetails(
  dims: ExtractedDimensions,
  conflicts: RequirementConflict[],
  questions: ClarificationQuestion[],
  projectAnalysis?: ProjectAnalysisResult,
): MissingDetail[] {
  const gaps: MissingDetail[] = [];
  const findQ = (dimOrId: string): string | undefined =>
    questions.find((q) => q.status !== 'ANSWERED' && q.affectedRequirements.includes(dimOrId))?.id;

  const pushGap = (gap: Omit<MissingDetail, 'id'>): void => {
    gaps.push({ id: `GAP-${String(gaps.length + 1).padStart(2, '0')}`, ...gap });
  };

  if (dims.productCategory.primary === 'unknown') {
    pushGap({
      dimension: 'productCategory',
      category: 'architecture',
      description: 'Product domain is unidentified; navigation and density patterns depend on it.',
      impact: 'BLOCKING',
      relatedQuestionId: findQ('productCategory'),
    });
  } else if (dims.productCategory.unresolvedAmbiguity) {
    pushGap({
      dimension: 'productCategory',
      category: 'functionality',
      description: dims.productCategory.unresolvedAmbiguity,
      impact: 'BLOCKING',
      relatedQuestionId: findQ('productCategory'),
    });
  }

  if (dims.pages.status !== 'STATED') {
    pushGap({
      dimension: 'pages',
      category: 'workflow',
      description: 'Required page/route scope has not been explicitly confirmed.',
      impact: projectAnalysis ? 'IMPORTANT' : 'BLOCKING',
      relatedQuestionId: findQ('pages'),
    });
  }

  if (dims.targetAudience.status === 'UNRESOLVED') {
    pushGap({
      dimension: 'targetAudience',
      category: 'workflow',
      description: 'Primary audience roles, goals, and technical familiarity are unspecified.',
      impact: 'IMPORTANT',
      relatedQuestionId: findQ('targetAudience'),
    });
  }

  if (dims.contentRequirements.status === 'MISSING_CRITICAL_ASSETS') {
    const missing = dims.contentRequirements.items
      .filter((c) => c.classification === 'REQUIRED_BUT_MISSING')
      .map((c) => c.type)
      .join(', ');
    pushGap({
      dimension: 'contentRequirements',
      category: 'content',
      description: `Authentic assets not yet supplied: ${missing}.`,
      impact: 'IMPORTANT',
      relatedQuestionId:
        questions.find((q) => q.affectedRequirements.some((a) => a.startsWith('CNT-')))?.id ??
        findQ('contentRequirements'),
    });
  }

  // Never assume security, auth, or payment details
  const hasPayOrAuth = dims.functionalRequirements.some(
    (r) => r.id === 'REQ-AUTH' || r.id === 'REQ-PAY' || r.id === 'REQ-RBAC',
  );
  if (hasPayOrAuth) {
    pushGap({
      dimension: 'functionalRequirements',
      category: 'security',
      description:
        'Authentication, RBAC permissions, or payment processing requires explicit provider/data-handling confirmation before backend implementation (never assumed).',
      impact: 'IMPORTANT',
    });
  }

  if (dims.targetAudience.accessibilityNeeds.length === 0) {
    pushGap({
      dimension: 'targetAudience',
      category: 'accessibility',
      description:
        'No specialized accessibility requirements supplied; applying WCAG 2.2 AA baseline as a safely inferable standard.',
      impact: 'SAFELY_INFERABLE',
    });
  }

  if (
    dims.visualPreferences.themeMode === 'UNRESOLVED' &&
    !dims.visualPreferences.preserveExistingIdentity
  ) {
    pushGap({
      dimension: 'visualPreferences',
      category: 'implementation',
      description: 'Theme mode preference (light, dark, dual, or system) is unspecified.',
      impact: 'OPTIONAL',
      relatedQuestionId: findQ('visualPreferences'),
    });
  }

  if (!projectAnalysis && dims.technologyRestrictions.status === 'UNKNOWN') {
    pushGap({
      dimension: 'technologyRestrictions',
      category: 'architecture',
      description: 'Target frontend stack/framework is unspecified for greenfield project.',
      impact: 'OPTIONAL',
    });
  }

  if (conflicts.length > 0) {
    for (const c of conflicts) {
      pushGap({
        dimension: c.category,
        category: c.category === 'SECURITY' ? 'security' : 'architecture',
        description: `Unresolved conflict (${c.id}): ${c.summary}`,
        impact: c.impact === 'CRITICAL' ? 'BLOCKING' : 'IMPORTANT',
        relatedQuestionId: findQ(c.id),
      });
    }
  }

  return gaps;
}
