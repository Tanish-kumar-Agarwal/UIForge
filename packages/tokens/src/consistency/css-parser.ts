/**
 * Structured, comment- and string-aware CSS + JSX/TSX/Tailwind lexer/scanner
 * for Phase 09.7 consistency analysis. Zero external dependencies, bounded runtime.
 */

export interface CssDeclarationRecord {
  filePath: string;
  line: number;
  column: number;
  selector: string;
  atRules: string[];
  property: string;
  value: string;
  isImportant: boolean;
  sourceKind: 'css' | 'inline-style' | 'tailwind-utility';
  isDynamic: boolean;
  orderIndex: number;
}

export interface UnsupportedSourceRecord {
  filePath: string;
  line: number;
  reason: string;
}

export interface ParsedSourceResult {
  declarations: CssDeclarationRecord[];
  dynamicCount: number;
  unsupported: UnsupportedSourceRecord[];
  malformed: boolean;
}

function lineColAt(src: string, index: number): { line: number; column: number } {
  let line = 1;
  let lastNl = -1;
  for (let i = 0; i < index; i++) {
    if (src.charCodeAt(i) === 10) {
      line++;
      lastNl = i;
    }
  }
  return { line, column: index - lastNl };
}

/**
 * Parses CSS stylesheets using a single-pass state-machine lexer that respects
 * comments, strings, nested parens (`rgb()`, `oklch()`, `clamp()`, `var()`),
 * `@media`/`@container`/`@supports` scopes, and cascade order.
 */
export function parseCssStylesheet(filePath: string, content: string): ParsedSourceResult {
  const declarations: CssDeclarationRecord[] = [];
  const unsupported: UnsupportedSourceRecord[] = [];
  let dynamicCount = 0;
  let malformed = false;
  let orderIndex = 0;

  interface BlockFrame {
    header: string;
    isAtRule: boolean;
  }

  const stack: BlockFrame[] = [];
  let buf = '';
  let bufStart = 0;
  let inComment = false;
  let quote: '"' | "'" | null = null;
  let parenDepth = 0;

  const currentSelector = (): string => {
    for (let i = stack.length - 1; i >= 0; i--) {
      if (!stack[i]!.isAtRule) return stack[i]!.header;
    }
    return ':root';
  };
  const currentAtRules = (): string[] => stack.filter((f) => f.isAtRule).map((f) => f.header);

  const flushDeclaration = (raw: string, startOffset: number): void => {
    const trimmed = raw.trim();
    if (!trimmed) return;
    // Ignore bare at-rule statements like @import / @custom-variant / @charset
    if (trimmed.startsWith('@')) {
      if (/^@apply\b/i.test(trimmed)) {
        const lc = lineColAt(content, startOffset);
        unsupported.push({
          filePath,
          line: lc.line,
          reason: 'Tailwind @apply directive requires compiled CSS expansion for full resolution.',
        });
      }
      return;
    }
    const colonIdx = findTopLevelColon(trimmed);
    if (colonIdx <= 0) return;
    const property = trimmed.slice(0, colonIdx).trim();
    let value = trimmed.slice(colonIdx + 1).trim();
    if (!property || !value) return;
    if (!/^(?:--[a-zA-Z0-9_-]+|[a-zA-Z-]+)$/.test(property)) return;

    const isImportant = /!\s*important\s*$/i.test(value);
    if (isImportant) {
      value = value.replace(/!\s*important\s*$/i, '').trim();
    }
    const isDynamic =
      /\b(?:attr|env|calc|color-mix)\s*\(/i.test(value) && !/^calc\(\s*100%/i.test(value);
    if (isDynamic) dynamicCount++;

    const lc = lineColAt(content, startOffset + raw.indexOf(property));
    declarations.push({
      filePath,
      line: lc.line,
      column: lc.column,
      selector: currentSelector(),
      atRules: currentAtRules(),
      property: property.startsWith('--') ? property : property.toLowerCase(),
      value,
      isImportant,
      sourceKind: 'css',
      isDynamic,
      orderIndex: orderIndex++,
    });
  };

  for (let i = 0; i < content.length; i++) {
    const ch = content[i]!;
    const next = content[i + 1];

    if (inComment) {
      if (ch === '*' && next === '/') {
        inComment = false;
        i++;
      }
      continue;
    }

    if (quote) {
      buf += ch;
      if (ch === '\\' && i + 1 < content.length) {
        buf += content[++i]!;
        continue;
      }
      if (ch === quote) quote = null;
      continue;
    }

    if (ch === '/' && next === '*') {
      inComment = true;
      i++;
      continue;
    }

    if (ch === '"' || ch === "'") {
      if (buf.length === 0) bufStart = i;
      quote = ch;
      buf += ch;
      continue;
    }

    if (ch === '(') {
      parenDepth++;
      buf += ch;
      continue;
    }
    if (ch === ')') {
      parenDepth = Math.max(0, parenDepth - 1);
      buf += ch;
      continue;
    }

    if (parenDepth === 0 && ch === '{') {
      const header = buf.trim().replace(/\s+/g, ' ');
      stack.push({ header: header || ':root', isAtRule: header.startsWith('@') });
      buf = '';
      bufStart = i + 1;
      continue;
    }

    if (parenDepth === 0 && ch === '}') {
      if (buf.trim().length > 0 && stack.length > 0 && !stack[stack.length - 1]!.isAtRule) {
        flushDeclaration(buf, bufStart);
      }
      if (stack.length === 0) {
        malformed = true;
      } else {
        stack.pop();
      }
      buf = '';
      bufStart = i + 1;
      continue;
    }

    if (parenDepth === 0 && ch === ';') {
      if (stack.length > 0) {
        flushDeclaration(buf, bufStart);
      } else if (buf.trim().startsWith('@')) {
        flushDeclaration(buf, bufStart);
      }
      buf = '';
      bufStart = i + 1;
      continue;
    }

    if (buf.length === 0 && /\s/.test(ch)) {
      bufStart = i + 1;
      continue;
    }
    if (buf.length === 0) bufStart = i;
    buf += ch;
  }

  if (inComment || quote || stack.length > 0) malformed = true;

  return { declarations, dynamicCount, unsupported, malformed };
}

function findTopLevelColon(raw: string): number {
  let quote: '"' | "'" | null = null;
  let paren = 0;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i]!;
    if (quote) {
      if (ch === '\\') {
        i++;
        continue;
      }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === '(') paren++;
    else if (ch === ')') paren = Math.max(0, paren - 1);
    else if (ch === ':' && paren === 0) return i;
  }
  return -1;
}

function camelToKebab(prop: string): string {
  return prop.startsWith('--') ? prop : prop.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
}

/**
 * Strips JS/TS comments cleanly while preserving string and template literal positions.
 */
function maskJsComments(src: string): string {
  const out = src.split('');
  let i = 0;
  while (i < src.length) {
    const ch = src[i]!;
    const next = src[i + 1];
    if (ch === '"' || ch === "'" || ch === '`') {
      const q = ch;
      i++;
      while (i < src.length) {
        if (src[i] === '\\') {
          i += 2;
          continue;
        }
        if (src[i] === q) {
          i++;
          break;
        }
        i++;
      }
      continue;
    }
    if (ch === '/' && next === '/') {
      while (i < src.length && src[i] !== '\n') {
        out[i] = ' ';
        i++;
      }
      continue;
    }
    if (ch === '/' && next === '*') {
      out[i] = ' ';
      out[i + 1] = ' ';
      i += 2;
      while (i < src.length && !(src[i] === '*' && src[i + 1] === '/')) {
        if (out[i] !== '\n') out[i] = ' ';
        i++;
      }
      if (i + 1 < src.length) {
        out[i] = ' ';
        out[i + 1] = ' ';
        i += 2;
      }
      continue;
    }
    i++;
  }
  return out.join('');
}

const TAILWIND_ARBITRARY_CLASS_RE =
  /\b(?:(?:sm|md|lg|xl|2xl|dark|hover|focus|focus-visible|active):)*?(bg|text|border|ring|fill|stroke|p|px|py|pt|pr|pb|pl|ps|pe|m|mx|my|mt|mr|mb|ml|ms|me|gap|gap-x|gap-y|rounded|rounded-[tlbrse]{1,2}|font|leading|tracking|duration|delay|ease)-\[([^\]]+)\]/g;

function mapTailwindPrefixToProp(prefix: string): string {
  if (prefix === 'bg') return 'background-color';
  if (prefix === 'text') return 'color-or-font-size';
  if (prefix === 'border' || prefix === 'ring' || prefix === 'fill' || prefix === 'stroke')
    return 'border-color';
  if (prefix.startsWith('p')) return 'padding';
  if (prefix.startsWith('m')) return 'margin';
  if (prefix.startsWith('gap')) return 'gap';
  if (prefix.startsWith('rounded')) return 'border-radius';
  if (prefix === 'font') return 'font-weight-or-family';
  if (prefix === 'leading') return 'line-height';
  if (prefix === 'tracking') return 'letter-spacing';
  if (prefix === 'duration') return 'transition-duration';
  if (prefix === 'delay') return 'transition-delay';
  if (prefix === 'ease') return 'transition-timing-function';
  return prefix;
}

/**
 * Extracts Tailwind arbitrary classes and inline React `style={{ ... }}` declarations
 * from JSX/TSX/HTML source while ignoring comments, SVG IDs, and unrelated text.
 */
export function parseMarkupOrJsx(filePath: string, content: string): ParsedSourceResult {
  const declarations: CssDeclarationRecord[] = [];
  const unsupported: UnsupportedSourceRecord[] = [];
  let dynamicCount = 0;
  let orderIndex = 0;
  const masked = maskJsComments(content);

  // Detect dynamic CSS-in-JS template expressions honestly as unsupported
  if (/\bstyled(?:\.[a-z]+|\([^)]*\))\s*`/i.test(masked)) {
    const idx = masked.search(/\bstyled(?:\.[a-z]+|\([^)]*\))\s*`/i);
    unsupported.push({
      filePath,
      line: lineColAt(content, Math.max(0, idx)).line,
      reason:
        'Dynamic CSS-in-JS styled template literal cannot be statically resolved without runtime execution.',
    });
  }

  // 1. Extract className="..." / class="..." / className={`...`} Tailwind arbitrary classes
  const classAttrRe = /\b(?:className|class)\s*=\s*(?:"([^"]*)"|'([^']*)'|\{\s*`([^`]*)`\s*\})/g;
  for (const m of masked.matchAll(classAttrRe)) {
    const rawVal = m[1] ?? m[2] ?? m[3] ?? '';
    if (rawVal.includes('${')) dynamicCount++;
    const baseOffset = (m.index ?? 0) + m[0].indexOf(rawVal);

    for (const cm of rawVal.matchAll(TAILWIND_ARBITRARY_CLASS_RE)) {
      const prefix = cm[1]!;
      const arbVal = cm[2]!.replace(/_/g, ' ').trim();
      const lc = lineColAt(content, baseOffset + (cm.index ?? 0));
      let prop = mapTailwindPrefixToProp(prefix);
      if (prop === 'color-or-font-size') {
        prop = /(?:\d|\.)(?:px|rem|em|vw|vh|%)$/.test(arbVal) ? 'font-size' : 'color';
      } else if (prop === 'font-weight-or-family') {
        prop = /^\d+$/.test(arbVal) ? 'font-weight' : 'font-family';
      }
      declarations.push({
        filePath,
        line: lc.line,
        column: lc.column,
        selector: `class:${cm[0]}`,
        atRules: cm[0].includes('dark:') ? ['dark:'] : [],
        property: prop,
        value: arbVal,
        isImportant: cm[0].startsWith('!'),
        sourceKind: 'tailwind-utility',
        isDynamic: false,
        orderIndex: orderIndex++,
      });
    }
  }

  // 2. Extract React inline style={{ ... }} object literal properties
  const styleAttrRe = /\bstyle\s*=\s*\{\{/g;
  for (const m of masked.matchAll(styleAttrRe)) {
    const start = (m.index ?? 0) + m[0].length;
    let depth = 2;
    let end = start;
    while (end < masked.length && depth > 0) {
      if (masked[end] === '{') depth++;
      else if (masked[end] === '}') depth--;
      end++;
    }
    const objBody = masked.slice(start, Math.max(start, end - 2));
    const entries = objBody.split(/,(?![^(]*\))/);
    let offset = start;
    for (const entry of entries) {
      const colon = entry.indexOf(':');
      if (colon > 0) {
        const keyRaw = entry
          .slice(0, colon)
          .trim()
          .replace(/^['"]|['"]$/g, '');
        const valRaw = entry.slice(colon + 1).trim();
        const prop = camelToKebab(keyRaw);
        const lc = lineColAt(content, offset + Math.max(0, entry.indexOf(keyRaw)));
        const strMatch = /^(['"])(.*)\1$/.exec(valRaw);
        const numMatch = /^-?\d+(?:\.\d+)?$/.exec(valRaw);
        if (strMatch) {
          declarations.push({
            filePath,
            line: lc.line,
            column: lc.column,
            selector: 'inline-style',
            atRules: [],
            property: prop,
            value: strMatch[2]!,
            isImportant: false,
            sourceKind: 'inline-style',
            isDynamic: false,
            orderIndex: orderIndex++,
          });
        } else if (numMatch) {
          declarations.push({
            filePath,
            line: lc.line,
            column: lc.column,
            selector: 'inline-style',
            atRules: [],
            property: prop,
            value: numMatch[0],
            isImportant: false,
            sourceKind: 'inline-style',
            isDynamic: false,
            orderIndex: orderIndex++,
          });
        } else if (valRaw.length > 0) {
          dynamicCount++;
          declarations.push({
            filePath,
            line: lc.line,
            column: lc.column,
            selector: 'inline-style',
            atRules: [],
            property: prop,
            value: valRaw,
            isImportant: false,
            sourceKind: 'inline-style',
            isDynamic: true,
            orderIndex: orderIndex++,
          });
        }
      }
      offset += entry.length + 1;
    }
  }

  return { declarations, dynamicCount, unsupported, malformed: false };
}
