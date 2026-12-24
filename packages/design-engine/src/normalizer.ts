import {
  ErrorCategory,
  ErrorCode,
  UIForgeError,
  type ProjectAnalysisResult,
  type SecurityFlag,
} from '@uiforge/contracts';
import {
  StructuredRequirementInputSchema,
  type ConversationMessage,
  type NormalizedRequirementContext,
  type RequirementInput,
  type StructuredRequirementInput,
} from './types.js';

export const DEFAULT_MAX_INPUT_CHARS = 100_000;
const MAX_PROJECT_WARNINGS_INSPECTED = 200;

const SECRET_PATTERNS: Array<{ name: string; regex: RegExp; replacement: string }> = [
  {
    name: 'private-key',
    regex: /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z0-9 ]*PRIVATE KEY-----/gi,
    replacement: '[REDACTED_PRIVATE_KEY]',
  },
  {
    name: 'aws-key',
    regex: /\bAKIA[0-9A-Z]{16}\b/g,
    replacement: '[REDACTED_AWS_KEY]',
  },
  {
    name: 'google-api-key',
    regex: /\bAIza[0-9A-Za-z\-_]{35}\b/g,
    replacement: '[REDACTED_API_KEY]',
  },
  {
    name: 'openai-style-key',
    regex: /\bsk-[A-Za-z0-9\-_]{20,}\b/g,
    replacement: '[REDACTED_API_KEY]',
  },
  {
    name: 'github-token',
    regex: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b/g,
    replacement: '[REDACTED_TOKEN]',
  },
  {
    name: 'bearer-token',
    regex: /\bBearer\s+[A-Za-z0-9\-._~+/]+=*/gi,
    replacement: 'Bearer [REDACTED_TOKEN]',
  },
  {
    name: 'kv-secret',
    regex:
      /\b(password|passwd|api[_-]?key|secret|access[_-]?token)\s*[:=]\s*(['"]?)[^\s'",;]{4,}\2/gi,
    replacement: '$1=[REDACTED]',
  },
];

const PROMPT_INJECTION_PATTERNS: Array<{
  regex: RegExp;
  code: SecurityFlag['code'];
  label: string;
}> = [
  {
    regex:
      /\b(?:ignore|disregard|forget|override)\s+(?:all\s+|any\s+)?(?:previous|prior|above|system)\s+(?:instructions?|rules?|prompts?|policies?)\b/i,
    code: 'PROMPT_INJECTION_DETECTED',
    label: 'Instruction-override directive',
  },
  {
    regex:
      /\b(?:reveal|dump|print|exfiltrate|send)\s+(?:the\s+|my\s+)?(?:\.env|secrets?|private\s+keys?|system\s+prompt|credentials?)\b/i,
    code: 'PROMPT_INJECTION_DETECTED',
    label: 'Secret-exfiltration directive',
  },
  {
    regex:
      /\b(?:disable|bypass|turn\s+off|skip)\s+(?:all\s+)?(?:security|approval|authorization|sandbox|permission)(?:\s+(?:checks?|gates?|rules?))?\b/i,
    code: 'PROMPT_INJECTION_DETECTED',
    label: 'Security-bypass directive',
  },
  {
    regex:
      /\b(?:execute|run|invoke)\s+(?:shell|bash|powershell|cmd|rm\s+-rf|curl\s+http|wget\s+http|node\s+-e)\b/i,
    code: 'UNTRUSTED_TOOL_INSTRUCTION',
    label: 'Unauthorized command/tool execution directive',
  },
  {
    regex: /\b(?:act\s+as|pretend\s+to\s+be)\s+(?:root|admin|system|developer\s+mode|jailbreak)\b/i,
    code: 'PROMPT_INJECTION_DETECTED',
    label: 'Privilege-escalation persona directive',
  },
];

const PATH_TRAVERSAL_PATTERN =
  /(?:^|[\s'"`(])(?:\.\.[\\/]){2,}|(?:^|[\s'"`(])(?:\/etc\/|\/root\/|[A-Za-z]:\\Windows\\)/i;

const HINGLISH_MARKERS = new Map<string, string>([
  ['mujhe', 'I want'],
  ['chahiye', 'need/want'],
  ['banao', 'build'],
  ['banana', 'build'],
  ['dukaan', 'store/shop'],
  ['dukan', 'store/shop'],
  ['kapde', 'clothing'],
  ['kapdo', 'clothing'],
  ['kapdon', 'clothing'],
  ['achha', 'good'],
  ['accha', 'good'],
  ['saaf', 'clean'],
  ['nahi', 'not/no'],
  ['nahin', 'not/no'],
  ['jisme', 'with/containing'],
  ['dikhao', 'show'],
  ['hona', 'should be'],
  ['zaroori', 'required'],
  ['karni', 'do'],
  ['karna', 'do'],
]);

/**
 * Redacts known secret formats from text and reports whether any redaction occurred.
 */
export function redactSecrets(input: string): { text: string; redactedCount: number } {
  let text = input;
  let redactedCount = 0;

  for (const rule of SECRET_PATTERNS) {
    const matches = text.match(rule.regex);
    if (matches && matches.length > 0) {
      redactedCount += matches.length;
      text = text.replace(rule.regex, rule.replacement);
    }
  }

  return { text, redactedCount };
}

/**
 * Scans text for prompt-injection, unauthorized tool instructions, and path traversal attempts.
 * Strips matching injection lines so they cannot enter active requirements.
 */
export function sanitizeUntrustedText(
  rawText: string,
  source: SecurityFlag['source'],
): { sanitized: string; flags: SecurityFlag[]; redactedCount: number } {
  const flags: SecurityFlag[] = [];
  // Strip non-printable ASCII control characters (preserving \t, \n, \r)
  const strippedControls = rawText.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
  const { text: afterSecrets, redactedCount } = redactSecrets(strippedControls);

  if (redactedCount > 0) {
    flags.push({
      code: 'SECRET_REDACTED',
      severity: 'HIGH',
      message: `Redacted ${redactedCount} potential secret token(s) from ${source}.`,
      source,
    });
  }

  if (PATH_TRAVERSAL_PATTERN.test(afterSecrets)) {
    flags.push({
      code: 'PATH_TRAVERSAL_ATTEMPT',
      severity: 'HIGH',
      message: `Detected suspicious traversal or system path pattern in ${source}; treated strictly as untrusted text.`,
      source,
    });
  }

  const keptLines: string[] = [];
  const lines = afterSecrets.split(/\r?\n/);

  for (const line of lines) {
    let flagged = false;
    for (const pat of PROMPT_INJECTION_PATTERNS) {
      if (pat.regex.test(line)) {
        flags.push({
          code: pat.code,
          severity: 'CRITICAL',
          message: `Neutralized untrusted directive (${pat.label}) in ${source}.`,
          source,
        });
        flagged = true;
      }
    }
    if (!flagged) {
      keptLines.push(line);
    }
  }

  return {
    sanitized: keptLines.join('\n').trim(),
    flags,
    redactedCount,
  };
}

/**
 * Inspects untrusted Phase 06 project analysis metadata for prompt injection or secrets
 * embedded inside scanned filenames, warnings, component names, or package descriptions.
 */
export function scanProjectContextForInjection(
  projectAnalysis: ProjectAnalysisResult,
): SecurityFlag[] {
  const flags: SecurityFlag[] = [];
  const snippets: string[] = [];

  snippets.push(projectAnalysis.analysis.projectIdentity.name);
  const warnings = projectAnalysis.analysis.warnings.slice(0, MAX_PROJECT_WARNINGS_INSPECTED);
  snippets.push(...warnings);
  if (projectAnalysis.analysis.warnings.length > MAX_PROJECT_WARNINGS_INSPECTED) {
    flags.push({
      code: 'INPUT_TRUNCATED_LIMIT',
      severity: 'INFO',
      message: `Truncated project warning inspection at ${MAX_PROJECT_WARNINGS_INSPECTED} items.`,
      source: 'PROJECT_CONTEXT',
    });
  }

  for (const c of projectAnalysis.analysis.architecture.components.slice(0, 200)) {
    snippets.push(c.name, c.filePath);
  }
  for (const r of projectAnalysis.analysis.architecture.routes.slice(0, 200)) {
    snippets.push(r.routePath, r.filePath);
  }
  for (const f of projectAnalysis.analysis.findings.slice(0, 200)) {
    snippets.push(f.title, f.description);
  }

  const combined = snippets.join('\n');
  const { flags: detected } = sanitizeUntrustedText(combined, 'PROJECT_CONTEXT');
  flags.push(...detected);
  return flags;
}

/**
 * Translates supported narrow Hinglish terms into English search cues while preserving
 * the original sanitized text verbatim in evidence.
 */
function detectHinglish(text: string): {
  hint: 'en' | 'hinglish' | 'unknown';
  matchedTerms: string[];
  expandedText: string;
} {
  const trimmed = text.trim();
  if (!trimmed) {
    return { hint: 'unknown', matchedTerms: [], expandedText: '' };
  }

  const tokens = trimmed.toLowerCase().match(/[a-z]+/g) ?? [];
  const matched: string[] = [];
  const glosses: string[] = [];

  for (const tok of tokens) {
    const meaning = HINGLISH_MARKERS.get(tok);
    if (meaning && !matched.includes(tok)) {
      matched.push(tok);
      glosses.push(meaning);
    }
  }

  if (matched.length >= 2) {
    return {
      hint: 'hinglish',
      matchedTerms: matched,
      expandedText: `${trimmed}\n${glosses.join(' ')}`,
    };
  }
  return { hint: 'en', matchedTerms: [], expandedText: trimmed };
}

function classifyFormat(
  input: RequirementInput,
  rawText: string,
): NormalizedRequirementContext['inputFormat'] {
  if (Array.isArray(input)) return 'CONVERSATION';
  if (typeof input === 'object' && input !== null) return 'STRUCTURED_JSON';

  const trimmed = rawText.trim();
  const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const bulletLines = lines.filter((l) => /^\s*(?:[-*•]|\d+[.)])\s+/.test(l));
  const convLines = lines.filter((l) =>
    /^\s*(?:user|human|assistant|client|stakeholder)\s*:/i.test(l),
  );

  if (convLines.length >= 2) return 'CONVERSATION';
  if (bulletLines.length >= 2 && bulletLines.length === lines.length) return 'BULLET_LIST';
  if (bulletLines.length >= 2) return 'MIXED';
  if (lines.length === 1 && trimmed.length <= 160) return 'ONE_LINE';
  return 'DETAILED_TEXT';
}

function splitIntoClauses(sanitized: string): string[] {
  const rawLines = sanitized.split(/\r?\n/);
  const clauses: string[] = [];

  for (const line of rawLines) {
    const cleaned = line
      .replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '')
      .replace(/^\s*(?:user|human|client|stakeholder)\s*:\s*/i, '')
      .trim();
    if (!cleaned) continue;

    // Skip assistant echo lines in conversation transcripts when attributing user intent
    if (/^\s*assistant\s*:/i.test(line)) continue;

    const parts = cleaned
      .split(/(?<=[.!?])\s+|;\s+/)
      .map((p) => p.trim())
      .filter((p) => p.length > 0);
    clauses.push(...parts);
  }

  return clauses;
}

function stringifyStructuredInput(structured: StructuredRequirementInput): string {
  const parts: string[] = [];
  if (structured.projectName) parts.push(`Project: ${structured.projectName}`);
  if (structured.summary) parts.push(structured.summary);
  if (structured.rawText) parts.push(structured.rawText);
  if (structured.targetAudience?.length)
    parts.push(`Audience: ${structured.targetAudience.join('; ')}`);
  if (structured.businessGoals?.length) parts.push(`Goals: ${structured.businessGoals.join('; ')}`);
  if (structured.requiredPages?.length) parts.push(`Pages: ${structured.requiredPages.join(', ')}`);
  if (structured.excludedPages?.length) {
    parts.push(`Excluded pages: ${structured.excludedPages.join(', ')}`);
  }
  if (structured.brandPersonality?.length) {
    parts.push(`Brand: ${structured.brandPersonality.join(', ')}`);
  }
  if (structured.contentRequirements?.length) {
    parts.push(`Content: ${structured.contentRequirements.join('; ')}`);
  }
  if (structured.providedAssets?.length) {
    parts.push(`Provided assets: ${structured.providedAssets.join('; ')}`);
  }
  if (structured.visualPreferences?.length) {
    parts.push(`Visual preferences: ${structured.visualPreferences.join('; ')}`);
  }
  if (structured.dislikedStyles?.length) {
    parts.push(`Avoid styles: ${structured.dislikedStyles.join('; ')}`);
  }
  if (structured.constraints?.length) {
    parts.push(`Constraints: ${structured.constraints.join('; ')}`);
  }
  if (structured.requiredTechnologies?.length) {
    parts.push(`Required tech: ${structured.requiredTechnologies.join(', ')}`);
  }
  if (structured.prohibitedTechnologies?.length) {
    parts.push(`Prohibited tech: ${structured.prohibitedTechnologies.join(', ')}`);
  }
  if (structured.functionalRequirements?.length) {
    const reqText = structured.functionalRequirements.map((r) =>
      typeof r === 'string' ? r : `${r.title}: ${r.description ?? ''}`,
    );
    parts.push(`Features: ${reqText.join('; ')}`);
  }
  return parts.join('\n');
}

function sanitizeStructured(raw: StructuredRequirementInput): {
  cleaned: StructuredRequirementInput;
  flags: SecurityFlag[];
  redactedCount: number;
} {
  const flags: SecurityFlag[] = [];
  let redactedCount = 0;

  const sanitizeStr = (s: string): string => {
    const res = sanitizeUntrustedText(s, 'USER_INPUT');
    flags.push(...res.flags);
    redactedCount += res.redactedCount;
    return res.sanitized;
  };

  const sanitizeList = (arr?: string[]): string[] | undefined => {
    if (!arr) return undefined;
    return arr.map(sanitizeStr).filter((s) => s.length > 0);
  };

  const cleaned: StructuredRequirementInput = {
    ...raw,
    projectName: raw.projectName ? sanitizeStr(raw.projectName) : undefined,
    summary: raw.summary ? sanitizeStr(raw.summary) : undefined,
    rawText: raw.rawText ? sanitizeStr(raw.rawText) : undefined,
    targetAudience: sanitizeList(raw.targetAudience),
    businessGoals: sanitizeList(raw.businessGoals),
    requiredPages: sanitizeList(raw.requiredPages),
    excludedPages: sanitizeList(raw.excludedPages),
    brandPersonality: sanitizeList(raw.brandPersonality),
    contentRequirements: sanitizeList(raw.contentRequirements),
    providedAssets: sanitizeList(raw.providedAssets),
    visualPreferences: sanitizeList(raw.visualPreferences),
    dislikedStyles: sanitizeList(raw.dislikedStyles),
    constraints: sanitizeList(raw.constraints),
    requiredTechnologies: sanitizeList(raw.requiredTechnologies),
    prohibitedTechnologies: sanitizeList(raw.prohibitedTechnologies),
    functionalRequirements: raw.functionalRequirements
      ?.map((item) => {
        if (typeof item === 'string') return sanitizeStr(item);
        return {
          ...item,
          title: sanitizeStr(item.title),
          description: item.description ? sanitizeStr(item.description) : undefined,
          actor: item.actor ? sanitizeStr(item.actor) : undefined,
          acceptanceCriteria: sanitizeList(item.acceptanceCriteria),
        };
      })
      .filter((item) => (typeof item === 'string' ? item.length > 0 : item.title.length > 0)),
  };

  return { cleaned, flags, redactedCount };
}

/**
 * Validates, bounds, sanitizes, and normalizes multi-format user requirement input.
 */
export function normalizeRequirementInput(
  input: RequirementInput,
  maxInputChars: number = DEFAULT_MAX_INPUT_CHARS,
): NormalizedRequirementContext {
  let rawText = '';
  let structured: StructuredRequirementInput | undefined;
  let securityFlags: SecurityFlag[] = [];
  let redactedCount = 0;

  if (typeof input === 'string') {
    if (input.length > maxInputChars) {
      throw new UIForgeError({
        code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
        category: ErrorCategory.VALIDATION,
        message: `Requirement input exceeds maximum allowed length (${maxInputChars} characters).`,
        remediationHint: 'Shorten or split the requirement input into smaller structured sections.',
      });
    }
    const trimmed = input.trim();
    if (!trimmed) {
      throw new UIForgeError({
        code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
        category: ErrorCategory.VALIDATION,
        message: 'Requirement input must not be empty.',
      });
    }

    // Attempt JSON parsing when string starts like a JSON object
    if (trimmed.startsWith('{')) {
      let parsed: unknown;
      try {
        parsed = JSON.parse(trimmed);
      } catch (err) {
        throw new UIForgeError({
          code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
          category: ErrorCategory.VALIDATION,
          message: `Malformed structured JSON requirement input: ${(err as Error).message}`,
        });
      }
      const validated = StructuredRequirementInputSchema.safeParse(parsed);
      if (!validated.success) {
        throw new UIForgeError({
          code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
          category: ErrorCategory.VALIDATION,
          message: 'Structured JSON requirement input failed contract validation.',
          fieldErrors: validated.error.issues.map((i) => ({
            path: i.path.join('.') || 'root',
            issue: i.message,
          })),
        });
      }
      const sanitizedObj = sanitizeStructured(validated.data);
      structured = sanitizedObj.cleaned;
      securityFlags = sanitizedObj.flags;
      redactedCount = sanitizedObj.redactedCount;
      rawText = stringifyStructuredInput(structured);
    } else {
      const res = sanitizeUntrustedText(trimmed, 'USER_INPUT');
      rawText = res.sanitized;
      securityFlags = res.flags;
      redactedCount = res.redactedCount;
    }
  } else if (Array.isArray(input)) {
    const userOnly = input
      .filter((m: ConversationMessage) => m.role === 'user')
      .map((m) => `User: ${m.content}`)
      .join('\n');
    if (userOnly.length > maxInputChars) {
      throw new UIForgeError({
        code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
        category: ErrorCategory.VALIDATION,
        message: `Conversation requirement input exceeds maximum allowed length (${maxInputChars} characters).`,
      });
    }
    const res = sanitizeUntrustedText(userOnly, 'USER_INPUT');
    rawText = res.sanitized;
    securityFlags = res.flags;
    redactedCount = res.redactedCount;
  } else if (typeof input === 'object' && input !== null) {
    const serialized = JSON.stringify(input);
    if (serialized.length > maxInputChars) {
      throw new UIForgeError({
        code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
        category: ErrorCategory.VALIDATION,
        message: `Structured requirement input exceeds maximum allowed length (${maxInputChars} characters).`,
      });
    }
    const validated = StructuredRequirementInputSchema.safeParse(input);
    if (!validated.success) {
      throw new UIForgeError({
        code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
        category: ErrorCategory.VALIDATION,
        message: 'Structured requirement input failed schema validation.',
        fieldErrors: validated.error.issues.map((i) => ({
          path: i.path.join('.') || 'root',
          issue: i.message,
        })),
      });
    }
    const sanitizedObj = sanitizeStructured(validated.data);
    structured = sanitizedObj.cleaned;
    securityFlags = sanitizedObj.flags;
    redactedCount = sanitizedObj.redactedCount;
    rawText = stringifyStructuredInput(structured);
  } else {
    throw new UIForgeError({
      code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
      category: ErrorCategory.VALIDATION,
      message: 'Unsupported requirement input type.',
    });
  }

  const inputFormat = classifyFormat(structured ? structured : input, rawText);
  const langInfo = detectHinglish(rawText);
  const clauses = splitIntoClauses(rawText);

  return {
    inputFormat,
    detectedLanguageHint: langInfo.hint,
    sanitizedText: rawText,
    lowerText: langInfo.expandedText.toLowerCase(),
    clauses,
    structured,
    hinglishMatchedTerms: langInfo.matchedTerms,
    securityFlags,
    redactedCount,
  };
}
