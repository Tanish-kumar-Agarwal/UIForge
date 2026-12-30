import type {
  AnalyzedReferenceItem,
  ReferenceAuthority,
  ReferenceCharacteristics,
  ReferenceInput,
  SecurityFlag,
} from '@uiforge/contracts';
import { dedupeStrings } from '../design-context/shared.js';
import {
  ALLOWED_WEB_CONTENT_TYPES,
  MAX_JSON_DEPTH,
  MAX_JSON_NODES,
  MAX_REDIRECT_HOPS,
  MAX_TEXT_BYTES,
  inspectSafeImageBase64,
  isSafeFileName,
  sanitizeReferenceText,
  validateResolvedIpAddress,
  validateSafeReferenceUrl,
} from './security.js';

export interface WebsiteReferenceRetrieverResult {
  finalUrl: string;
  redirectChain?: string[];
  resolvedIps?: string[];
  contentType: string;
  textContent: string;
}

export interface ReferenceAnalyzerAdapters {
  /** Optional provider-neutral URL retriever — NEVER invoked unless `input.networkAuthorized === true`. */
  urlRetriever?: {
    name: string;
    fetchText: (safeUrl: string) => Promise<WebsiteReferenceRetrieverResult>;
  };
  /** Optional provider-neutral vision analyzer for uploaded screenshots. */
  visionAdapter?: {
    name: string;
    describeImage: (input: {
      format: string;
      contentBase64: string;
      widthPx?: number;
      heightPx?: number;
    }) => Promise<string[]>;
  };
}

function emptyCharacteristics(): ReferenceCharacteristics {
  return {
    composition: [],
    hierarchy: [],
    typography: [],
    colorRelationships: [],
    spacing: [],
    informationDensity: [],
    componentCharacteristics: [],
    imagery: [],
    motionCues: [],
    brandExpression: [],
  };
}

function detectThemeHint(text: string): AnalyzedReferenceItem['detectedThemeHint'] {
  const lower = text.toLowerCase();
  const hasLight =
    /\b(?:light\s+mode|light\s+theme|light\s+surface|white\s+background|bright\s+canvas)\b/.test(
      lower,
    );
  const hasDark =
    /\b(?:dark\s+mode|dark\s+theme|dark\s+surface|dark\s+background|obsidian|charcoal\s+canvas)\b/.test(
      lower,
    );
  if (hasLight && hasDark) return 'DUAL';
  if (hasDark) return 'DARK';
  if (hasLight) return 'LIGHT';
  return 'UNKNOWN';
}

function extractCuesFromText(
  rawText: string,
  chars: ReferenceCharacteristics,
): {
  mandatoryConstraints: string[];
  themeHint: AnalyzedReferenceItem['detectedThemeHint'];
} {
  const lines = rawText
    .split(/\r?\n|(?<=[.!?;])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 4);
  const mandatoryConstraints: string[] = [];

  for (const line of lines) {
    if (
      /\b(?:grid|column|asymmetric|centered|sidebar|split|layout|canvas|measure|reading\s+column)\b/i.test(
        line,
      )
    ) {
      chars.composition.push(line.slice(0, 220));
    }
    if (
      /\b(?:hierarchy|headline|display|focal|subgrid|heading|h1|metadata|scannab|above\s+the\s+fold)\b/i.test(
        line,
      )
    ) {
      chars.hierarchy.push(line.slice(0, 220));
    }
    if (
      /\b(?:font|typeface|serif|sans|grotesk|monospace|typography|tabular|leading|tracking|font-family)\b/i.test(
        line,
      )
    ) {
      chars.typography.push(line.slice(0, 220));
    }
    if (
      /\b(?:color|palette|accent|neutral|contrast|light\s+mode|dark\s+mode|surface|monochrome|chroma|hue|tone|oklch)\b/i.test(
        line,
      )
    ) {
      chars.colorRelationships.push(line.slice(0, 220));
    }
    if (
      /\b(?:spacing|padding|margin|gap|rhythm|whitespace|breathing\s+room|8px|4px|rem)\b/i.test(
        line,
      )
    ) {
      chars.spacing.push(line.slice(0, 220));
    }
    if (
      /\b(?:dense|density|compact|spacious|minimal|airier|crowded|table|row\s+height)\b/i.test(line)
    ) {
      chars.informationDensity.push(line.slice(0, 220));
    }
    if (
      /\b(?:button|card|input|modal|drawer|border|radius|rounded|sharp|hairline|shadow|elevation|flat|component|icon)\b/i.test(
        line,
      )
    ) {
      chars.componentCharacteristics.push(line.slice(0, 220));
    }
    if (
      /\b(?:photo|photography|image|imagery|illustration|avatar|media|figure|texture|grain)\b/i.test(
        line,
      )
    ) {
      chars.imagery.push(line.slice(0, 220));
    }
    if (
      /\b(?:motion|animation|transition|ease|easing|parallax|reduced[- ]motion|static|scroll|hover|micro[- ]interaction)\b/i.test(
        line,
      )
    ) {
      chars.motionCues.push(line.slice(0, 220));
    }
    if (
      /\b(?:brand|voice|tone|calm|editorial|bold|playful|luxury|technical|trust|dignified|serious|warm|sharp|industrial)\b/i.test(
        line,
      )
    ) {
      chars.brandExpression.push(line.slice(0, 220));
    }
    if (
      /\b(?:must|required|mandatory|never|do\s+not|prohibit|forbidden|always|minimum\s+contrast|wcag)\b/i.test(
        line,
      )
    ) {
      mandatoryConstraints.push(line.slice(0, 220));
    }
  }

  return {
    mandatoryConstraints: dedupeStrings(mandatoryConstraints),
    themeHint: detectThemeHint(rawText),
  };
}

function finalizeCharacteristics(c: ReferenceCharacteristics): ReferenceCharacteristics {
  return {
    composition: dedupeStrings(c.composition).slice(0, 12),
    hierarchy: dedupeStrings(c.hierarchy).slice(0, 12),
    typography: dedupeStrings(c.typography).slice(0, 12),
    colorRelationships: dedupeStrings(c.colorRelationships).slice(0, 12),
    spacing: dedupeStrings(c.spacing).slice(0, 12),
    informationDensity: dedupeStrings(c.informationDensity).slice(0, 12),
    componentCharacteristics: dedupeStrings(c.componentCharacteristics).slice(0, 12),
    imagery: dedupeStrings(c.imagery).slice(0, 12),
    motionCues: dedupeStrings(c.motionCues).slice(0, 12),
    brandExpression: dedupeStrings(c.brandExpression).slice(0, 12),
  };
}

function translateToOriginalGuidance(
  sourceType: ReferenceInput['sourceType'],
  authority: ReferenceAuthority,
  chars: ReferenceCharacteristics,
): string[] {
  const prefix =
    authority === 'MANDATORY_BRAND_REQUIREMENT'
      ? 'Apply approved brand rule'
      : 'Adapt original principle (do not copy proprietary layout/assets)';
  const out: string[] = [];
  if (chars.composition.length > 0) {
    out.push(
      `${prefix} — composition: translate spatial pacing into a project-native responsive grid.`,
    );
  }
  if (chars.hierarchy.length > 0) {
    out.push(
      `${prefix} — hierarchy: preserve scannability and focal clarity using project-native headings and order.`,
    );
  }
  if (chars.typography.length > 0) {
    out.push(
      `${prefix} — typography: reinterpret scale contrast and reading measure with licensed project fonts.`,
    );
  }
  if (chars.colorRelationships.length > 0) {
    out.push(
      `${prefix} — color: borrow relative luminance/accent restraint while enforcing WCAG 2.2 AA contrast.`,
    );
  }
  if (chars.spacing.length > 0 || chars.informationDensity.length > 0) {
    out.push(
      `${prefix} — spacing & density: match content rhythm to actual project density needs.`,
    );
  }
  if (chars.componentCharacteristics.length > 0) {
    out.push(
      `${prefix} — components: align geometry/elevation principles using native semantic HTML controls.`,
    );
  }
  if (chars.motionCues.length > 0) {
    out.push(
      `${prefix} — motion: restrain transitions to meaningful state feedback respecting reduced motion.`,
    );
  }
  if (out.length === 0) {
    out.push(
      `Reference (${sourceType}) yielded limited structural cues; gather explicit annotations or guidelines before applying visual changes.`,
    );
  }
  return out;
}

function walkFigmaJson(
  node: unknown,
  chars: ReferenceCharacteristics,
  flags: SecurityFlag[],
  state: {
    count: number;
    radii: Set<number>;
    spacing: Set<number>;
    fonts: Set<string>;
    colors: number;
    components: Set<string>;
    hasEffects: boolean;
    cycleDetected: boolean;
    seen: WeakSet<object>;
  },
  depth: number,
): void {
  if (
    depth > MAX_JSON_DEPTH ||
    state.count >= MAX_JSON_NODES ||
    node === null ||
    typeof node !== 'object'
  ) {
    return;
  }
  if (state.seen.has(node)) {
    state.cycleDetected = true;
    return;
  }
  state.seen.add(node);
  state.count++;

  if (Array.isArray(node)) {
    for (const item of node) walkFigmaJson(item, chars, flags, state, depth + 1);
    return;
  }

  const rec = node as Record<string, unknown>;
  if (typeof rec['name'] === 'string') {
    const clean = sanitizeReferenceText(rec['name']);
    flags.push(...clean.flags);
    if (rec['type'] === 'COMPONENT' || rec['type'] === 'COMPONENT_SET') {
      state.components.add(clean.sanitized.slice(0, 60));
    }
  }
  if (rec['layoutMode'] === 'HORIZONTAL' || rec['layoutMode'] === 'VERTICAL') {
    chars.composition.push(`Auto-layout flow detected: ${rec['layoutMode']} stack.`);
  }
  if (typeof rec['itemSpacing'] === 'number' && Number.isFinite(rec['itemSpacing'])) {
    state.spacing.add(Math.round(rec['itemSpacing']));
  }
  for (const padKey of ['paddingLeft', 'paddingRight', 'paddingTop', 'paddingBottom']) {
    const v = rec[padKey];
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0) state.spacing.add(Math.round(v));
  }
  if (
    typeof rec['cornerRadius'] === 'number' &&
    Number.isFinite(rec['cornerRadius']) &&
    rec['cornerRadius'] >= 0
  ) {
    state.radii.add(Math.round(rec['cornerRadius']));
  }
  if (Array.isArray(rec['fills']) && rec['fills'].length > 0) {
    state.colors += rec['fills'].length;
  }
  if (Array.isArray(rec['effects']) && rec['effects'].length > 0) {
    state.hasEffects = true;
  }
  const style = rec['style'];
  if (style && typeof style === 'object') {
    const st = style as Record<string, unknown>;
    if (typeof st['fontFamily'] === 'string') {
      const clean = sanitizeReferenceText(st['fontFamily']);
      flags.push(...clean.flags);
      state.fonts.add(clean.sanitized.slice(0, 60));
    }
    if (typeof st['fontSize'] === 'number' && Number.isFinite(st['fontSize'])) {
      chars.typography.push(`Exported font size cue: ${st['fontSize']}px.`);
    }
  }
  // Support Figma Variables / DTCG-like token exports (`typography`, `color`, `spacing`)
  if (typeof rec['$type'] === 'string') {
    const t = rec['$type'];
    if (t === 'color') state.colors++;
    if (t === 'fontFamily' && typeof rec['$value'] === 'string') {
      const clean = sanitizeReferenceText(rec['$value']);
      flags.push(...clean.flags);
      state.fonts.add(clean.sanitized.slice(0, 60));
    }
    if (t === 'dimension' && typeof rec['$value'] === 'string') {
      chars.spacing.push(`Exported dimension token value: ${rec['$value']}.`);
    }
  }

  for (const val of Object.values(rec)) {
    if (val && typeof val === 'object') {
      walkFigmaJson(val, chars, flags, state, depth + 1);
    }
  }
}

export async function analyzeSingleReference(
  input: ReferenceInput,
  adapters: ReferenceAnalyzerAdapters = {},
): Promise<AnalyzedReferenceItem> {
  const chars = emptyCharacteristics();
  const securityFlags: SecurityFlag[] = [];
  const limitations: string[] = [];
  const license =
    input.licenseOrAttribution ??
    'User-supplied reference; verify usage rights and avoid copying proprietary assets.';
  const authority: ReferenceAuthority =
    input.sourceType === 'BRAND_GUIDELINES' && input.userApprovedMandatory
      ? 'MANDATORY_BRAND_REQUIREMENT'
      : input.sourceType === 'DESIGN_INSPIRATION' || input.sourceType === 'WEBSITE_REFERENCE_URL'
        ? 'OPTIONAL_INSPIRATION'
        : 'INFERRED_CHARACTERISTIC';

  if (input.fileName && !isSafeFileName(input.fileName)) {
    securityFlags.push({
      code: 'PROMPT_INJECTION_DETECTED',
      severity: 'HIGH',
      message: `Unsafe filename rejected (path traversal/absolute path): '${input.fileName.slice(0, 80)}'.`,
      source: 'USER_INPUT',
    });
    return {
      referenceId: input.referenceId,
      sourceType: input.sourceType,
      label: input.label,
      status: 'REJECTED_SECURITY',
      authority,
      confidence: 'UNKNOWN',
      provenance: `Rejected file '${input.fileName}'`,
      licenseOrAttribution: license,
      extractedCharacteristics: chars,
      originalAdaptableGuidance: [],
      mandatoryConstraints: [],
      detectedThemeHint: 'UNKNOWN',
      securityFlags,
      limitations: ['Path-traversal or absolute file paths are forbidden.'],
      rejectionReason: 'Unsafe filename path rejected by security boundary.',
    };
  }

  const annotationClean = (input.annotations ?? []).map((a) => {
    const res = sanitizeReferenceText(a);
    securityFlags.push(...res.flags);
    return res.sanitized;
  });

  // 1. UPLOADED_SCREENSHOT
  if (input.sourceType === 'UPLOADED_SCREENSHOT') {
    let info: ReturnType<typeof inspectSafeImageBase64> | undefined;
    if (input.contentBase64) {
      try {
        info = inspectSafeImageBase64(input.contentBase64);
      } catch (err) {
        return {
          referenceId: input.referenceId,
          sourceType: input.sourceType,
          label: input.label,
          status: 'UNSUPPORTED_FORMAT',
          authority,
          confidence: 'UNKNOWN',
          provenance: input.fileName ?? input.label,
          licenseOrAttribution: license,
          extractedCharacteristics: chars,
          originalAdaptableGuidance: [],
          mandatoryConstraints: [],
          detectedThemeHint: 'UNKNOWN',
          securityFlags,
          limitations: ['Image failed magic-byte or size validation.'],
          rejectionReason: (err as Error).message,
        };
      }
    } else if (annotationClean.length === 0 && !input.textContent) {
      return {
        referenceId: input.referenceId,
        sourceType: input.sourceType,
        label: input.label,
        status: 'REJECTED_INVALID_INPUT',
        authority,
        confidence: 'UNKNOWN',
        provenance: input.fileName ?? input.label,
        licenseOrAttribution: license,
        extractedCharacteristics: chars,
        originalAdaptableGuidance: [],
        mandatoryConstraints: [],
        detectedThemeHint: 'UNKNOWN',
        securityFlags,
        limitations: ['No image payload or annotations provided.'],
        rejectionReason:
          'Uploaded screenshot requires base64 image data or structured annotations.',
      };
    }

    let visionUsed = false;
    const combinedNotes = [...annotationClean];
    if (input.textContent) {
      const clean = sanitizeReferenceText(input.textContent);
      securityFlags.push(...clean.flags);
      combinedNotes.push(clean.sanitized);
    }
    if (info && input.contentBase64 && adapters.visionAdapter) {
      try {
        const desc = await adapters.visionAdapter.describeImage({
          format: info.format,
          contentBase64: input.contentBase64,
          widthPx: info.widthPx,
          heightPx: info.heightPx,
        });
        for (const d of desc) {
          const clean = sanitizeReferenceText(d);
          securityFlags.push(...clean.flags);
          combinedNotes.push(clean.sanitized);
        }
        visionUsed = true;
      } catch (err) {
        limitations.push(
          `Optional vision adapter '${adapters.visionAdapter.name}' failed: ${(err as Error).message}`,
        );
      }
    }

    if (info?.widthPx && info?.heightPx) {
      const ratio = info.widthPx / info.heightPx;
      chars.composition.push(
        `Screenshot canvas ${info.widthPx}×${info.heightPx}px (${ratio >= 1.2 ? 'landscape desktop' : ratio <= 0.75 ? 'portrait mobile' : 'compact/tablet'} framing).`,
      );
    }
    const extracted = extractCuesFromText(combinedNotes.join('\n'), chars);
    if (!visionUsed) {
      limitations.push(
        'Local-first build validates image magic bytes and dimensions without running computer-vision pixel inference; attach an optional visionAdapter or provide annotations for visual semantics.',
      );
    }
    const finalChars = finalizeCharacteristics(chars);
    return {
      referenceId: input.referenceId,
      sourceType: input.sourceType,
      label: input.label,
      // Honest classification: without an authorized visionAdapter, pixels are NOT analyzed —
      // only magic bytes, dimensions, and optional user text annotations are inspected.
      status: visionUsed ? 'ANALYZED' : 'PARTIAL_EXTRACTION',
      authority,
      confidence: visionUsed ? 'MEDIUM' : combinedNotes.length > 0 ? 'LOW' : 'UNKNOWN',
      provenance: `Screenshot '${input.fileName ?? input.label}'${info ? ` (${info.format}, ${info.byteSize}B)` : ''}`,
      licenseOrAttribution: license,
      extractedCharacteristics: finalChars,
      originalAdaptableGuidance: translateToOriginalGuidance(
        input.sourceType,
        authority,
        finalChars,
      ),
      mandatoryConstraints:
        authority === 'MANDATORY_BRAND_REQUIREMENT' ? extracted.mandatoryConstraints : [],
      detectedThemeHint: extracted.themeHint,
      securityFlags,
      limitations,
      metadata: info
        ? {
            widthPx: info.widthPx,
            heightPx: info.heightPx,
            byteSize: info.byteSize,
            detectedFormat: info.format,
            externalAdapterUsed: visionUsed,
            externalAdapterName: visionUsed ? adapters.visionAdapter?.name : undefined,
          }
        : undefined,
    };
  }

  // 2. WEBSITE_REFERENCE_URL
  if (input.sourceType === 'WEBSITE_REFERENCE_URL') {
    let safeUrl: string | undefined;
    if (input.url) {
      try {
        safeUrl = validateSafeReferenceUrl(input.url);
      } catch (err) {
        securityFlags.push({
          code: 'PROMPT_INJECTION_DETECTED',
          severity: 'CRITICAL',
          message: (err as Error).message,
          source: 'USER_INPUT',
        });
        return {
          referenceId: input.referenceId,
          sourceType: input.sourceType,
          label: input.label,
          status: 'REJECTED_SECURITY',
          authority,
          confidence: 'UNKNOWN',
          provenance: 'Blocked unsafe reference URL',
          licenseOrAttribution: license,
          extractedCharacteristics: chars,
          originalAdaptableGuidance: [],
          mandatoryConstraints: [],
          detectedThemeHint: 'UNKNOWN',
          securityFlags,
          limitations: ['URL failed SSRF / protocol / credential security validation.'],
          rejectionReason: (err as Error).message,
        };
      }
    }

    let snapshotText = input.textContent;
    let adapterUsed = false;
    if (!snapshotText && !safeUrl && annotationClean.length === 0) {
      return {
        referenceId: input.referenceId,
        sourceType: input.sourceType,
        label: input.label,
        status: 'REJECTED_INVALID_INPUT',
        authority,
        confidence: 'UNKNOWN',
        provenance: input.label,
        licenseOrAttribution: license,
        extractedCharacteristics: chars,
        originalAdaptableGuidance: [],
        mandatoryConstraints: [],
        detectedThemeHint: 'UNKNOWN',
        securityFlags,
        limitations: ['Website reference requires a safe URL or sanitized snapshot text.'],
        rejectionReason: 'Missing url and textContent for WEBSITE_REFERENCE_URL.',
      };
    }
    if (!snapshotText && safeUrl) {
      if (!input.networkAuthorized) {
        return {
          referenceId: input.referenceId,
          sourceType: input.sourceType,
          label: input.label,
          status: 'NETWORK_AUTHORIZATION_REQUIRED',
          authority,
          confidence: 'UNKNOWN',
          provenance: safeUrl,
          licenseOrAttribution: license,
          extractedCharacteristics: chars,
          originalAdaptableGuidance: [],
          mandatoryConstraints: [],
          detectedThemeHint: 'UNKNOWN',
          securityFlags,
          limitations: [
            'UIForge never fetches external website URLs silently; set networkAuthorized=true with an explicit urlRetriever adapter or supply sanitized snapshot text.',
          ],
          rejectionReason:
            'Explicit network authorization required before retrieving website references.',
          metadata: { sanitizedUrl: safeUrl, externalAdapterUsed: false },
        };
      }
      if (!adapters.urlRetriever) {
        return {
          referenceId: input.referenceId,
          sourceType: input.sourceType,
          label: input.label,
          status: 'PARTIAL_EXTRACTION',
          authority,
          confidence: 'UNKNOWN',
          provenance: safeUrl,
          licenseOrAttribution: license,
          extractedCharacteristics: chars,
          originalAdaptableGuidance: [],
          mandatoryConstraints: [],
          detectedThemeHint: 'UNKNOWN',
          securityFlags,
          limitations: [
            'No urlRetriever adapter configured in local-first runtime; supply sanitized HTML/CSS snapshot text or attach an authorized retriever.',
          ],
          metadata: { sanitizedUrl: safeUrl, externalAdapterUsed: false },
        };
      }
      try {
        const fetched = await adapters.urlRetriever.fetchText(safeUrl);
        const hops = fetched.redirectChain ?? [];
        if (hops.length > MAX_REDIRECT_HOPS) {
          throw new Error(
            `Redirect chain length (${hops.length}) exceeds maximum (${MAX_REDIRECT_HOPS}).`,
          );
        }
        // Validate every redirect hop and final URL against SSRF policy
        for (const hop of [...hops, fetched.finalUrl]) {
          validateSafeReferenceUrl(hop);
        }
        // Validate any resolved IPs reported by the retriever against DNS-rebinding ranges
        for (const ip of fetched.resolvedIps ?? []) {
          validateResolvedIpAddress(ip);
        }
        // Enforce content-type allowlist and reject oversized bodies (no silent truncation)
        const baseContentType = (fetched.contentType.split(';')[0] ?? '').trim().toLowerCase();
        if (!ALLOWED_WEB_CONTENT_TYPES.has(baseContentType)) {
          throw new Error(
            `Disallowed response content-type '${baseContentType || 'unknown'}'; expected text/html, text/css, text/plain, or application/xhtml+xml.`,
          );
        }
        const byteLen = Buffer.byteLength(fetched.textContent, 'utf8');
        if (byteLen > MAX_TEXT_BYTES) {
          throw new Error(
            `Retrieved response body (${byteLen} bytes) exceeds maximum allowed limit (${MAX_TEXT_BYTES} bytes).`,
          );
        }
        snapshotText = fetched.textContent;
        adapterUsed = true;
      } catch (err) {
        securityFlags.push({
          code: 'INVALID_EXTERNAL_OUTPUT_REJECTED',
          severity: 'CRITICAL',
          message: `Website retrieval rejected: ${(err as Error).message}`,
          source: 'AGENT_OUTPUT',
        });
        return {
          referenceId: input.referenceId,
          sourceType: input.sourceType,
          label: input.label,
          status: 'REJECTED_SECURITY',
          authority,
          confidence: 'UNKNOWN',
          provenance: safeUrl,
          licenseOrAttribution: license,
          extractedCharacteristics: chars,
          originalAdaptableGuidance: [],
          mandatoryConstraints: [],
          detectedThemeHint: 'UNKNOWN',
          securityFlags,
          limitations: ['Redirect chain or retrieved payload failed security validation.'],
          rejectionReason: (err as Error).message,
          metadata: { sanitizedUrl: safeUrl, externalAdapterUsed: false },
        };
      }
    }

    const clean = sanitizeReferenceText(snapshotText ?? '');
    securityFlags.push(...clean.flags);
    // Extract basic CSS/HTML structural cues without executing scripts or copying proprietary CSS verbatim
    const stripped = clean.sanitized
      .replace(
        /<(?:script|svg|iframe|object|embed|noscript)[\s\S]*?<\/(?:script|svg|iframe|object|embed|noscript)>/gi,
        ' ',
      )
      .replace(/<(?:iframe|object|embed)\b[^>]*\/?>/gi, ' ')
      .replace(/<[^>]+>/g, '\n');
    const fontMatches = [...clean.sanitized.matchAll(/font-family\s*:\s*([^;}{]{2,80})/gi)].map(
      (m) => `CSS font-family cue: ${m[1]!.trim().slice(0, 60)}`,
    );
    chars.typography.push(...fontMatches.slice(0, 4));
    const varMatches = [...clean.sanitized.matchAll(/--[a-z0-9-]+(?=\s*:)/gi)];
    if (varMatches.length > 0) {
      chars.colorRelationships.push(
        `Detected ${varMatches.length} CSS custom property token reference(s).`,
      );
    }
    const extracted = extractCuesFromText([stripped, ...annotationClean].join('\n'), chars);
    const finalChars = finalizeCharacteristics(chars);
    return {
      referenceId: input.referenceId,
      sourceType: input.sourceType,
      label: input.label,
      status: snapshotText || annotationClean.length > 0 ? 'ANALYZED' : 'PARTIAL_EXTRACTION',
      authority,
      confidence: adapterUsed || snapshotText ? 'MEDIUM' : 'LOW',
      provenance: safeUrl ?? input.label,
      licenseOrAttribution: license,
      extractedCharacteristics: finalChars,
      originalAdaptableGuidance: translateToOriginalGuidance(
        input.sourceType,
        authority,
        finalChars,
      ),
      mandatoryConstraints: [],
      detectedThemeHint: extracted.themeHint,
      securityFlags,
      limitations: [
        ...limitations,
        ...(!adapterUsed && snapshotText
          ? [
              'Analyzed caller-supplied HTML/CSS snapshot text directly (no live HTTP network retrieval performed).',
            ]
          : []),
        'Website references are strictly OPTIONAL_INSPIRATION; extract structural ideas only and never clone proprietary branding or markup.',
      ],
      metadata: {
        sanitizedUrl: safeUrl,
        externalAdapterUsed: adapterUsed,
        externalAdapterName: adapterUsed ? adapters.urlRetriever?.name : undefined,
      },
    };
  }

  // 3. FIGMA_EXPORT
  if (input.sourceType === 'FIGMA_EXPORT') {
    let parsedJson: unknown = input.jsonContent;
    if (!parsedJson && input.textContent) {
      try {
        parsedJson = JSON.parse(input.textContent);
      } catch {
        return {
          referenceId: input.referenceId,
          sourceType: input.sourceType,
          label: input.label,
          status: 'UNSUPPORTED_FORMAT',
          authority,
          confidence: 'UNKNOWN',
          provenance: input.fileName ?? input.label,
          licenseOrAttribution: license,
          extractedCharacteristics: chars,
          originalAdaptableGuidance: [],
          mandatoryConstraints: [],
          detectedThemeHint: 'UNKNOWN',
          securityFlags,
          limitations: ['Figma export must be valid JSON (no proprietary Figma API required).'],
          rejectionReason: 'Malformed Figma export JSON.',
        };
      }
    }
    if (!parsedJson || typeof parsedJson !== 'object') {
      return {
        referenceId: input.referenceId,
        sourceType: input.sourceType,
        label: input.label,
        status: 'REJECTED_INVALID_INPUT',
        authority,
        confidence: 'UNKNOWN',
        provenance: input.fileName ?? input.label,
        licenseOrAttribution: license,
        extractedCharacteristics: chars,
        originalAdaptableGuidance: [],
        mandatoryConstraints: [],
        detectedThemeHint: 'UNKNOWN',
        securityFlags,
        limitations: ['Provide jsonContent or JSON textContent from a user-supplied Figma export.'],
        rejectionReason: 'Missing Figma export JSON payload.',
      };
    }

    const state = {
      count: 0,
      radii: new Set<number>(),
      spacing: new Set<number>(),
      fonts: new Set<string>(),
      colors: 0,
      components: new Set<string>(),
      hasEffects: false,
      cycleDetected: false,
      seen: new WeakSet<object>(),
    };
    walkFigmaJson(parsedJson, chars, securityFlags, state, 0);
    if (state.spacing.size > 0) {
      chars.spacing.push(
        `Exported spacing scale samples: ${Array.from(state.spacing)
          .sort((a, b) => a - b)
          .slice(0, 8)
          .join(', ')}px.`,
      );
    }
    if (state.radii.size > 0) {
      chars.componentCharacteristics.push(
        `Exported corner-radius samples: ${Array.from(state.radii)
          .sort((a, b) => a - b)
          .slice(0, 6)
          .join(', ')}px.`,
      );
    }
    if (state.fonts.size > 0) {
      chars.typography.push(
        `Exported font family references: ${Array.from(state.fonts).sort().join(', ')}.`,
      );
    }
    if (state.colors > 0) {
      chars.colorRelationships.push(
        `Detected ${state.colors} color fill/token entry(ies) — translate conceptually into semantic roles rather than copying verbatim brand hexes.`,
      );
    }
    if (state.components.size > 0) {
      chars.componentCharacteristics.push(
        `Exported reusable component names (${state.components.size}): ${Array.from(state.components).sort().slice(0, 8).join(', ')}.`,
      );
    }
    if (state.hasEffects) {
      chars.componentCharacteristics.push('Elevation/effect layers present in Figma export.');
    }
    const extracted = extractCuesFromText(annotationClean.join('\n'), chars);
    if (state.cycleDetected) {
      limitations.push(
        'Circular object reference detected and skipped to prevent infinite recursion.',
      );
    }
    if (state.count >= MAX_JSON_NODES) {
      limitations.push(`Figma export traversal capped at ${MAX_JSON_NODES} nodes to stay bounded.`);
    }
    limitations.push(
      'Parsed locally from user-supplied export without proprietary Figma API access.',
    );
    const finalChars = finalizeCharacteristics(chars);
    return {
      referenceId: input.referenceId,
      sourceType: input.sourceType,
      label: input.label,
      status: 'ANALYZED',
      authority,
      confidence: state.count > 0 ? 'MEDIUM' : 'LOW',
      provenance: `Figma export '${input.fileName ?? input.label}' (${state.count} node(s) inspected)`,
      licenseOrAttribution: license,
      extractedCharacteristics: finalChars,
      originalAdaptableGuidance: translateToOriginalGuidance(
        input.sourceType,
        authority,
        finalChars,
      ),
      mandatoryConstraints: [],
      detectedThemeHint: extracted.themeHint,
      securityFlags,
      limitations,
    };
  }

  // 4 & 5. DESIGN_INSPIRATION and BRAND_GUIDELINES
  const rawCombined = [input.textContent ?? '', ...annotationClean].join('\n').trim();
  if (!rawCombined) {
    return {
      referenceId: input.referenceId,
      sourceType: input.sourceType,
      label: input.label,
      status: 'REJECTED_INVALID_INPUT',
      authority,
      confidence: 'UNKNOWN',
      provenance: input.label,
      licenseOrAttribution: license,
      extractedCharacteristics: chars,
      originalAdaptableGuidance: [],
      mandatoryConstraints: [],
      detectedThemeHint: 'UNKNOWN',
      securityFlags,
      limitations: ['No text content or annotations provided.'],
      rejectionReason: `${input.sourceType} requires textContent or annotations.`,
    };
  }

  const clean = sanitizeReferenceText(rawCombined);
  securityFlags.push(...clean.flags);
  const extracted = extractCuesFromText(clean.sanitized, chars);
  const finalChars = finalizeCharacteristics(chars);

  if (input.sourceType === 'BRAND_GUIDELINES' && !input.userApprovedMandatory) {
    limitations.push(
      'Brand guideline was not marked userApprovedMandatory=true; treated as INFERRED_CHARACTERISTIC rather than binding rule.',
    );
  }
  return {
    referenceId: input.referenceId,
    sourceType: input.sourceType,
    label: input.label,
    status: 'ANALYZED',
    authority,
    confidence: authority === 'MANDATORY_BRAND_REQUIREMENT' ? 'HIGH' : 'MEDIUM',
    provenance: `${input.sourceType === 'BRAND_GUIDELINES' ? 'Brand guidelines' : 'Design inspiration'}: '${input.fileName ?? input.label}'`,
    licenseOrAttribution: license,
    extractedCharacteristics: finalChars,
    originalAdaptableGuidance: translateToOriginalGuidance(input.sourceType, authority, finalChars),
    mandatoryConstraints:
      authority === 'MANDATORY_BRAND_REQUIREMENT' ? extracted.mandatoryConstraints : [],
    detectedThemeHint: extracted.themeHint,
    securityFlags,
    limitations,
  };
}
