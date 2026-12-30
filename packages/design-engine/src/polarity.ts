/**
 * Shared clause-scoped intent and polarity analyzer for @uiforge/design-engine.
 *
 * Splits natural-language clauses at contrastive, exception, and polarity-shift
 * boundaries and classifies each matched span into one of six distinct intent classes:
 *   REQUIRED | PERMITTED | OPTIONAL | PROHIBITED | CONDITIONAL | UNRESOLVED
 *
 * Crucially, this analyzer never conflates:
 * - permission / exception ("may use X", "except React") with obligation (REQUIRED), or
 * - absence of necessity ("React is not needed", "don't need pricing") with prohibition (PROHIBITED), or
 * - conditional phrasing ("only if", "unless") or hedging ("maybe", "TBD") with unconditional intent.
 */

export type IntentClass =
  'REQUIRED' | 'PERMITTED' | 'OPTIONAL' | 'PROHIBITED' | 'CONDITIONAL' | 'UNRESOLVED';

export type IntentPolarity = 'POSITIVE' | 'NEGATIVE' | 'MIXED' | 'ABSENT';

export interface PolaritySegment {
  text: string;
  lower: string;
  intent: IntentClass;
  polarity: 'POSITIVE' | 'NEGATIVE';
  isException: boolean;
}

const CONTRAST_SPLIT_REGEX =
  /,\s*(?=(?:but|however|instead|rather|yet|while|although|use|build\s+with|build\s+an?|create|make|switch\s+to|stick\s+(?:to|with)|just|only(?!\s+(?:if|when)\b)|plus|add|include|show|require|prefer|keep|want|need|enable|disable|allow|disallow|permit|you\s+may|may\s+use|can\s+use|maybe|perhaps|possibly|no|not|without|never|neither|avoid|skip|drop|exclude|remove|zero|do\s+not|don'?t|won'?t|must\s+not|should\s+not)\b)|\s+(?:but|however|instead\s+of|rather\s+than)\s+|\s+and\s+(?=(?:no|not|without|never|neither|avoid|skip|drop|exclude|remove|prohibit|forbid|ban|don'?t|do\s+not|use|build\s+with|show|require|add|include|prefer|keep|want|need|enable|disable|allow|disallow|permit|maybe|perhaps|possibly)\b)/i;

// Note: "do not need" / "don't need" / "not needed" are absence of necessity (OPTIONAL), NOT hard prohibition!
const LEADING_OPTIONAL_REGEX =
  /^\s*(?:(?:we\s+|i\s+|they\s+|users?\s+)?(?:do\s+not|don'?t|doesn'?t|no\s+longer)\s+need|optionally|optional|nice[\s-]+to[\s-]+have)\b/i;

const TRAILING_OPTIONAL_REGEX =
  /\b(?:(?:is|are|was|were)\s+(?:not\s+(?:needed|required|necessary|mandatory|essential)|isn'?t\s+(?:needed|required|necessary)|aren'?t\s+(?:needed|required|necessary)|unnecessary|optional|non-?mandatory|non-?essential|nice[\s-]+to[\s-]+have)|not\s+(?:needed|required|necessary|mandatory|essential)|optional|non-?mandatory|non-?essential|nice[\s-]+to[\s-]+have|can\s+be\s+(?:omitted|skipped)|if\s+helpful)\s*[.!?]*$/i;

const LEADING_PROHIBITION_REGEX =
  /^\s*(?:(?:we\s+|i\s+|they\s+|users?\s+)?(?:do\s+not|don'?t|never|should\s+not|shouldn'?t|must\s+not|mustn'?t|cannot|can'?t|won'?t|will\s+not)\s+(?:want|use|build|create|include|add|have|make|support|require|enable|allow|expose|store|log)?|neither|no(?!\s+longer\s+need\b)|not(?!\s+(?:only|just|needed|required|necessary|mandatory|essential|sure)\b)|without|avoid(?:ed)?|ban(?:ned)?|forbid(?:den)?|prohibit(?:ed)?|exclude[ds]?|skip(?:ped)?|drop(?:ped)?|remove[ds]?|disable[ds]?|disallow(?:ed)?|zero)\b/i;

const TRAILING_PROHIBITION_REGEX =
  /\b(?:(?:is|are|was|were)\s+(?:not\s+(?:allowed|permitted|supported|included|used|in\s+scope)|excluded|prohibited|forbidden|banned|out\s+of\s+scope|disabled|disallowed|off)|prohibited|forbidden|banned|excluded|disallowed|disabled|not\s+allowed|not\s+permitted|out\s+of\s+scope)\s*[.!?]*$/i;

// Avoid flipping affirmative moderation/inspection requirements with trailing relative clauses
// (e.g., "Support viewing accounts that are banned." or "Review users whose accounts are banned.")
const RELATIVE_CLAUSE_TRAILING_STATUS_REGEX =
  /\b(?:that|which|who|whom|whose(?:\s+[a-z0-9_-]+){1,3})\s+(?:(?:is|are|was|were)\s+)?(?:banned|excluded|disabled|prohibited|forbidden|disallowed|not\s+allowed|not\s+permitted|off)\s*[.!?]*$/i;

function hasTrailingProhibition(trimmed: string): boolean {
  if (!TRAILING_PROHIBITION_REGEX.test(trimmed)) return false;
  if (RELATIVE_CLAUSE_TRAILING_STATUS_REGEX.test(trimmed)) return false;
  return true;
}

const PERMITTED_REGEX =
  /\b(?:you\s+may(?:\s+use|\s+include|\s+add)?|may\s+(?:use|include|add)|can\s+use|allow(?:ed|list(?:ed)?)?|permit(?:ted)?|acceptable|ok\s+to\s+use|fine\s+to\s+use|feel\s+free\s+to\s+use)\b/i;

const CONDITIONAL_REGEX =
  /\b(?:only\s+if|only\s+when|provided\s+that|as\s+long\s+as|depending\s+on|unless)\b|^\s*(?:if|when)\s+[a-z0-9\s'-]{2,40},|\b(?:if|when)\s+(?:users?|it|we|they|plans?|data|rest|api|ssr|auth|checkout|payments?)\b/i;

const UNRESOLVED_REGEX =
  /\b(?:maybe|perhaps|possibly|might|not\s+sure|unsure|undecided|tbd|to\s+be\s+decided|pending\s+decision|unclear|whether\s+to|thinking\s+about|consider(?:ing)?)\b/i;

const INLINE_NEGATION_CUE_REGEX =
  /\b(?:do\s+not|don'?t|never|no|not|without|avoid|ban|forbid|prohibit|exclude|skip|drop|remove|disallow|zero)\b/i;

const EXCEPTION_MARKER_REGEX = /(?:,\s*)?\b(except(?:\s+for)?|unless)\b/i;

const POSITIVE_OVERRIDE_CUE_REGEX =
  /\b(?:use|build\s+with|with|add|include|require|want|need|enable|show|prefer|keep|allow|permit|support|only|just)\b/i;

const LEADING_CONDITION_KEEP_REGEX = /^\s*(?:if|when)\s+[^,;]{2,45},/i;

/**
 * Splits normalized clauses into intent- and polarity-tagged discourse segments.
 * Preserves coordinated lists inside a single negative clause (e.g.,
 * "We don't want a cart, checkout, or payments.") as one PROHIBITED segment.
 */
export function splitPolaritySegments(clauses: string[]): PolaritySegment[] {
  const segments: PolaritySegment[] = [];

  for (const rawClause of clauses) {
    const trimmed = rawClause.trim();
    if (!trimmed) continue;

    // Handle explicit "..., except <X>" (PERMITTED) and "..., unless <X>" (CONDITIONAL)
    const exceptMatch = EXCEPTION_MARKER_REGEX.exec(trimmed);
    const chunks: Array<{ text: string; exceptionKind?: 'PERMITTED' | 'CONDITIONAL' }> = [];

    if (exceptMatch && exceptMatch.index !== undefined) {
      const marker = (exceptMatch[1] ?? '').toLowerCase();
      const before = trimmed.slice(0, exceptMatch.index).trim();
      const after = trimmed.slice(exceptMatch.index + exceptMatch[0].length).trim();
      if (before) chunks.push({ text: before });
      if (after) {
        chunks.push({
          text: after,
          exceptionKind: marker.startsWith('unless') ? 'CONDITIONAL' : 'PERMITTED',
        });
      }
    } else {
      chunks.push({ text: trimmed });
    }

    for (const chunk of chunks) {
      if (chunk.exceptionKind) {
        const intent: IntentClass = LEADING_PROHIBITION_REGEX.test(chunk.text)
          ? 'PROHIBITED'
          : chunk.exceptionKind;
        segments.push({
          text: chunk.text,
          lower: chunk.text.toLowerCase(),
          intent,
          polarity: intent === 'PROHIBITED' ? 'NEGATIVE' : 'POSITIVE',
          isException: true,
        });
        continue;
      }

      // Preserve leading conditional clauses ("If needed, add GraphQL.") intact
      if (LEADING_CONDITION_KEEP_REGEX.test(chunk.text)) {
        const intent = classifySegmentIntent(chunk.text);
        segments.push({
          text: chunk.text,
          lower: chunk.text.toLowerCase(),
          intent,
          polarity: intent === 'PROHIBITED' ? 'NEGATIVE' : 'POSITIVE',
          isException: false,
        });
        continue;
      }

      const parts = chunk.text
        .split(CONTRAST_SPLIT_REGEX)
        .map((p) => p.replace(/^[\s,;:-]+|[\s,;:-]+$/g, '').trim())
        .filter((p) => p.length > 0);

      for (const part of parts) {
        const intent = classifySegmentIntent(part);
        segments.push({
          text: part,
          lower: part.toLowerCase(),
          intent,
          polarity: intent === 'PROHIBITED' ? 'NEGATIVE' : 'POSITIVE',
          isException: false,
        });
      }
    }
  }

  return segments;
}

/**
 * Classifies a standalone discourse segment into one of the 6 canonical intent classes.
 * Checks absence-of-necessity (OPTIONAL) before PROHIBITED so "React is not needed" or
 * "We don't need a pricing page" is never conflated with a hard prohibition.
 */
export function classifySegmentIntent(segmentText: string): IntentClass {
  const trimmed = segmentText.trim();
  if (!trimmed) return 'UNRESOLVED';

  // "not only X" / "not just X" is affirmative emphasis
  if (/^\s*not\s+(?:only|just)\b/i.test(trimmed)) return 'REQUIRED';

  // Check explicit UNRESOLVED hedging first ("maybe", "TBD", "not sure whether to")
  if (UNRESOLVED_REGEX.test(trimmed)) return 'UNRESOLVED';

  // Check absence of necessity / optionality BEFORE hard prohibition!
  if (LEADING_OPTIONAL_REGEX.test(trimmed) || TRAILING_OPTIONAL_REGEX.test(trimmed)) {
    return 'OPTIONAL';
  }

  // Check conditional clauses BEFORE unconditional REQUIRED/PROHIBITED
  if (CONDITIONAL_REGEX.test(trimmed)) {
    return 'CONDITIONAL';
  }

  // Check explicit prohibition / exclusion / ban (guard relative clauses like "accounts that are banned")
  if (LEADING_PROHIBITION_REGEX.test(trimmed) || hasTrailingProhibition(trimmed)) {
    return 'PROHIBITED';
  }

  // Check explicit permission / allowlisting (never conflate with obligation!)
  if (PERMITTED_REGEX.test(trimmed)) {
    return 'PERMITTED';
  }

  return 'REQUIRED';
}

export interface EvaluatedIntentResult {
  intent: IntentClass | 'ABSENT' | 'MIXED';
  intents: IntentClass[];
  evidenceByIntent: Partial<Record<IntentClass, string>>;
  polarity: IntentPolarity;
  evidence?: string;
}

/**
 * Evaluates a regex pattern across all intent-tagged segments, distinguishing
 * REQUIRED, PERMITTED, OPTIONAL, PROHIBITED, CONDITIONAL, and UNRESOLVED.
 * Also catches tight inline negation/optionality inside a segment (e.g. "React with no jQuery").
 */
export function evaluatePatternIntent(
  segments: PolaritySegment[],
  pattern: RegExp,
): EvaluatedIntentResult {
  const intents: IntentClass[] = [];
  const evidenceByIntent: Partial<Record<IntentClass, string>> = {};

  const nonGlobal = pattern.global
    ? new RegExp(pattern.source, pattern.flags.replace('g', ''))
    : pattern;

  const recordIntent = (intent: IntentClass, segText: string): void => {
    if (!intents.includes(intent)) intents.push(intent);
    evidenceByIntent[intent] ??= segText.slice(0, 220);
  };

  for (const seg of segments) {
    const match = nonGlobal.exec(seg.text);
    if (!match || match.index === undefined) continue;

    let matchIntent: IntentClass = seg.intent;

    // Refine local inline modifiers when the overall segment is REQUIRED
    if (matchIntent === 'REQUIRED') {
      const prefix = seg.text.slice(0, match.index);
      const suffix = seg.text.slice(match.index + match[0].length);

      if (/^\s*\(\s*optional\s*\)/i.test(suffix)) {
        matchIntent = 'OPTIONAL';
      } else if (/^\s+(?:is|are)?\s*not\s+(?:needed|required|necessary)/i.test(suffix)) {
        matchIntent = 'OPTIONAL';
      } else if (
        /^\s+(?:is|are)?\s*(?:not\s+(?:allowed|permitted|used|supported)|prohibited|forbidden|banned|disallowed|excluded)\b/i.test(
          suffix,
        )
      ) {
        matchIntent = 'PROHIBITED';
      } else if (/^\s+(?:is|are)?\s*(?:allowed|permitted|ok|acceptable)\b/i.test(suffix)) {
        matchIntent = 'PERMITTED';
      } else {
        const negMatches = [...prefix.matchAll(new RegExp(INLINE_NEGATION_CUE_REGEX.source, 'gi'))];
        const posMatches = [
          ...prefix.matchAll(new RegExp(POSITIVE_OVERRIDE_CUE_REGEX.source, 'gi')),
        ];
        const lastNeg = negMatches[negMatches.length - 1];
        const lastPos = posMatches[posMatches.length - 1];
        if (lastNeg && lastNeg.index !== undefined) {
          const negEnd = lastNeg.index + lastNeg[0].length;
          const posAfterNeg = lastPos && lastPos.index !== undefined && lastPos.index >= negEnd;
          const gap = prefix.slice(negEnd);
          const isNotOnly = lastNeg[0].toLowerCase() === 'not' && /^\s*(?:only|just)\b/i.test(gap);
          if (!isNotOnly && !posAfterNeg && gap.length <= 28 && !/[,;]/.test(gap)) {
            matchIntent = 'PROHIBITED';
          }
        }
      }
    }

    recordIntent(matchIntent, seg.text);
  }

  if (intents.length === 0) {
    return {
      intent: 'ABSENT',
      intents: [],
      evidenceByIntent: {},
      polarity: 'ABSENT',
    };
  }

  const hasReq = intents.includes('REQUIRED');
  const hasProh = intents.includes('PROHIBITED');
  const polarity: IntentPolarity =
    hasReq && hasProh
      ? 'MIXED'
      : hasProh && intents.every((i) => i === 'PROHIBITED')
        ? 'NEGATIVE'
        : hasProh && !hasReq
          ? 'NEGATIVE'
          : 'POSITIVE';

  if (intents.length === 1) {
    const sole = intents[0]!;
    return {
      intent: sole,
      intents,
      evidenceByIntent,
      polarity,
      evidence: evidenceByIntent[sole],
    };
  }

  return {
    intent: 'MIXED',
    intents,
    evidenceByIntent,
    polarity,
    evidence: evidenceByIntent['REQUIRED'] ?? evidenceByIntent[intents[0]!],
  };
}

/**
 * Backward-compatible polarity helper derived strictly from evaluatePatternIntent.
 */
export function evaluatePatternPolarity(
  segments: PolaritySegment[],
  pattern: RegExp,
): { polarity: IntentPolarity; evidence?: string } {
  const evaluated = evaluatePatternIntent(segments, pattern);
  return { polarity: evaluated.polarity, evidence: evaluated.evidence };
}

/**
 * Returns true ONLY when a pattern appears with unconditional REQUIRED intent
 * (never for PROHIBITED, PERMITTED, OPTIONAL, CONDITIONAL, or UNRESOLVED mentions).
 */
export function hasPositiveMention(segments: PolaritySegment[], pattern: RegExp): boolean {
  const evaluated = evaluatePatternIntent(segments, pattern);
  return evaluated.intents.includes('REQUIRED');
}

/**
 * Finds the first segment matching pattern (optionally preferring an intent class or polarity).
 */
export function findSegmentEvidence(
  segments: PolaritySegment[],
  pattern: RegExp,
  fallback: string,
  preferredPolarity?: 'POSITIVE' | 'NEGATIVE' | IntentClass,
): string {
  const nonGlobal = pattern.global
    ? new RegExp(pattern.source, pattern.flags.replace('g', ''))
    : pattern;
  if (preferredPolarity) {
    for (const seg of segments) {
      const matchesFilter =
        preferredPolarity === 'POSITIVE' || preferredPolarity === 'NEGATIVE'
          ? seg.polarity === preferredPolarity
          : seg.intent === preferredPolarity;
      if (matchesFilter && nonGlobal.test(seg.text)) {
        return seg.text.slice(0, 220);
      }
    }
  }
  for (const seg of segments) {
    if (nonGlobal.test(seg.text)) {
      return seg.text.slice(0, 220);
    }
  }
  return fallback;
}
