import * as path from 'node:path';
import ts from 'typescript';
import type {
  DesignTokenFile,
  FontDeclaration,
  SkippedFile,
  TokenCategoryCounts,
  TokenSummary,
} from '@uiforge/contracts';
import type { SecurityBoundaryManager } from './security.js';
import type { DependencyAnalysis, DiscoveredFiles } from './workspace.js';

export interface StyleAnalysisResult {
  hasTailwindV4Css: boolean;
  cssVariablesCount: number;
  mediaQueriesCount: number;
  containerQueriesCount: number;
  fonts: FontDeclaration[];
  tokenSummary: TokenSummary;
  skippedFiles: SkippedFile[];
  warnings: string[];
}

function emptyCategoryCounts(): TokenCategoryCounts {
  return {
    color: 0,
    typography: 0,
    spacing: 0,
    sizing: 0,
    radius: 0,
    shadow: 0,
    other: 0,
  };
}

function mergeCounts(target: TokenCategoryCounts, add: TokenCategoryCounts): void {
  target.color += add.color;
  target.typography += add.typography;
  target.spacing += add.spacing;
  target.sizing += add.sizing;
  target.radius += add.radius;
  target.shadow += add.shadow;
  target.other += add.other;
}

function classifyTokenName(name: string, typeHint?: string): keyof TokenCategoryCounts {
  const hint = (typeHint ?? '').toLowerCase();
  const key = name.toLowerCase();

  if (
    hint === 'color' ||
    /(?:^|[-_.])(color|colour|bg|background|fg|foreground|fill|stroke|border-color|accent|brand|surface|muted|primary|secondary|destructive)/.test(
      key,
    )
  ) {
    return 'color';
  }
  if (
    hint === 'fontfamily' ||
    hint === 'fontsize' ||
    hint === 'fontweight' ||
    hint === 'letterspacing' ||
    hint === 'lineheight' ||
    hint === 'typography' ||
    /(?:^|[-_.])(font|text|type|leading|tracking|line-height|letter-spacing)/.test(key)
  ) {
    return 'typography';
  }
  if (hint === 'dimension' && /(?:^|[-_.])(space|spacing|gap|pad|padding|margin)/.test(key)) {
    return 'spacing';
  }
  if (/(?:^|[-_.])(space|spacing|gap|pad|padding|margin)/.test(key)) {
    return 'spacing';
  }
  if (/(?:^|[-_.])(radius|rounded|corner)/.test(key)) {
    return 'radius';
  }
  if (/(?:^|[-_.])(shadow|elevation)/.test(key)) {
    return 'shadow';
  }
  if (/(?:^|[-_.])(size|sizing|width|height|container|breakpoint)/.test(key)) {
    return 'sizing';
  }
  return 'other';
}

function lineNumberAt(content: string, index: number): number {
  let line = 1;
  for (let i = 0; i < index && i < content.length; i++) {
    if (content[i] === '\n') line++;
  }
  return line;
}

function normalizeFontFamilyName(raw: string): string {
  return raw
    .trim()
    .replace(/^['"]|['"]$/g, '')
    .replace(/\s+/g, ' ');
}

function isFontPackageName(pkgName: string): boolean {
  return (
    pkgName.startsWith('@fontsource/') ||
    pkgName.startsWith('@fontsource-variable/') ||
    pkgName.startsWith('@expo-google-fonts/') ||
    pkgName === 'geist' ||
    pkgName === 'next/font'
  );
}

/**
 * Cohesive static analyzer for stylesheets, design tokens, Tailwind configs,
 * HTML font references, and font assets. Reads every untrusted file strictly
 * through SecurityBoundaryManager without executing code or fetching URLs.
 */
export class StyleAnalyzer {
  private readonly rootPath: string;
  private readonly security: SecurityBoundaryManager;

  constructor(rootPath: string, security: SecurityBoundaryManager) {
    this.rootPath = rootPath;
    this.security = security;
  }

  public analyze(
    files: DiscoveredFiles,
    deps: DependencyAnalysis,
    appRoot: string,
  ): StyleAnalysisResult {
    let hasTailwindV4Css = false;
    let cssVariablesCount = 0;
    let tailwindThemeTokens = 0;
    let mediaQueriesCount = 0;
    let containerQueriesCount = 0;

    const byCategory = emptyCategoryCounts();
    const tokenFiles: DesignTokenFile[] = [];
    const fonts: FontDeclaration[] = [];
    const skippedFiles: SkippedFile[] = [];
    const warnings: string[] = [];

    // 1. Single-pass CSS / SCSS / SASS / LESS inspection
    for (const relCss of files.styleFiles) {
      const fullPath = path.join(this.rootPath, relCss);
      const readRes = this.security.safeReadFileDetailed(fullPath);
      if (!readRes.ok) {
        skippedFiles.push({ filePath: relCss, reason: readRes.reason, detail: readRes.detail });
        continue;
      }

      const content = readRes.content;
      if (/@import\s+['"]tailwindcss['"]/.test(content) || /@theme\b/.test(content)) {
        hasTailwindV4Css = true;
      }

      const mediaMatches = content.match(/@media\b/g);
      if (mediaMatches) mediaQueriesCount += mediaMatches.length;

      const containerMatches = content.match(/@container\b/g);
      if (containerMatches) containerQueriesCount += containerMatches.length;

      // Track Tailwind v4 @theme block ranges accurately with brace depth
      const themeRanges = findThemeBlockRanges(content);
      let fileThemeTokens = 0;
      const fileCategories = emptyCategoryCounts();

      // CSS custom properties (--name: value)
      const cssVarRegex = /(--[a-zA-Z0-9_-]+)\s*:\s*([^;{}]+)(?:;|(?=\})|$)/g;
      let varMatch: RegExpExecArray | null;
      while ((varMatch = cssVarRegex.exec(content)) !== null) {
        const varName = varMatch[1];
        const varValue = varMatch[2]?.trim() ?? '';
        if (!varName) continue;

        cssVariablesCount++;
        const category = classifyTokenName(varName);
        fileCategories[category]++;
        byCategory[category]++;

        const inThemeBlock = themeRanges.some(
          ([start, end]) => varMatch !== null && varMatch.index >= start && varMatch.index <= end,
        );
        if (inThemeBlock) {
          fileThemeTokens++;
          tailwindThemeTokens++;
        }

        // CSS custom properties holding font stacks
        if (/^--.*font/i.test(varName) && varValue.length > 0) {
          const primaryFamily = normalizeFontFamilyName(varValue.split(',')[0] ?? varValue);
          if (primaryFamily && !primaryFamily.startsWith('var(')) {
            fonts.push({
              family: primaryFamily,
              source: inThemeBlock ? 'tailwind-theme' : 'css-variable',
              location: { filePath: relCss, line: lineNumberAt(content, varMatch.index) },
              confidence: 'CONFIRMED',
              usageStatus: 'declared',
              detail: `${varName}: ${varValue.slice(0, 80)}`,
            });
          }
        }
      }

      if (fileThemeTokens > 0) {
        tokenFiles.push({
          filePath: relCss,
          format: 'css-theme',
          status: 'parsed',
          tokenCount: fileThemeTokens,
          categories: fileCategories,
        });
      }

      // @font-face declarations
      const fontFaceRegex = /@font-face\s*\{([^}]*)\}/gi;
      let faceMatch: RegExpExecArray | null;
      while ((faceMatch = fontFaceRegex.exec(content)) !== null) {
        const body = faceMatch[1] ?? '';
        const famMatch = body.match(/font-family\s*:\s*([^;]+)/i);
        if (famMatch && famMatch[1]) {
          const fam = normalizeFontFamilyName(famMatch[1]);
          if (fam) {
            fonts.push({
              family: fam,
              source: 'font-face',
              location: { filePath: relCss, line: lineNumberAt(content, faceMatch.index) },
              confidence: 'CONFIRMED',
              usageStatus: 'declared',
            });
          }
        }
      }

      // font-family declarations (outside @font-face blocks already captured)
      const fontFamilyRegex = /font-family\s*:\s*([^;{}]+)/gi;
      let ffMatch: RegExpExecArray | null;
      while ((ffMatch = fontFamilyRegex.exec(content)) !== null) {
        const rawStack = ffMatch[1]?.trim() ?? '';
        if (!rawStack) continue;
        // Skip duplicate @font-face entries by checking preceding selector context
        const before = content.slice(Math.max(0, ffMatch.index - 200), ffMatch.index);
        if (/@font-face\s*\{[^}]*$/i.test(before)) continue;

        const first = normalizeFontFamilyName(rawStack.split(',')[0] ?? rawStack);
        if (first && !first.startsWith('var(') && first.toLowerCase() !== 'inherit') {
          fonts.push({
            family: first,
            source: 'css-font-family',
            location: { filePath: relCss, line: lineNumberAt(content, ffMatch.index) },
            confidence: 'PROBABLE',
            usageStatus: 'declared',
            detail: rawStack.slice(0, 80),
          });
        }
      }

      // CSS @import references to external font providers (static only, zero fetch)
      const cssImportFontRegex =
        /@import\s+(?:url\()?['"](https?:\/\/(?:fonts\.googleapis\.com|use\.typekit\.net|fonts\.bunny\.net)[^'"]+)['"]/gi;
      let impMatch: RegExpExecArray | null;
      while ((impMatch = cssImportFontRegex.exec(content)) !== null) {
        const url = impMatch[1] ?? '';
        const families = extractGoogleFontFamilies(url);
        for (const family of families) {
          fonts.push({
            family,
            source: 'css-import',
            location: { filePath: relCss, line: lineNumberAt(content, impMatch.index) },
            confidence: 'CONFIRMED',
            usageStatus: 'referenced',
          });
        }
      }
    }

    // 2. Tailwind v3 config AST analysis (zero code execution!)
    for (const relCfg of files.configFiles) {
      const base = path.basename(relCfg);
      if (!/^tailwind\.config\.(?:js|ts|mjs|cjs)$/.test(base)) continue;

      const fullPath = path.join(this.rootPath, relCfg);
      const readRes = this.security.safeReadFileDetailed(fullPath);
      if (!readRes.ok) {
        skippedFiles.push({ filePath: relCfg, reason: readRes.reason, detail: readRes.detail });
        continue;
      }

      const parsedTw = parseTailwindConfigAst(relCfg, readRes.content);
      tailwindThemeTokens += parsedTw.tokenCount;
      mergeCounts(byCategory, parsedTw.categories);
      tokenFiles.push({
        filePath: relCfg,
        format: 'tailwind-config',
        status: parsedTw.tokenCount > 0 ? 'parsed' : 'candidate',
        tokenCount: parsedTw.tokenCount,
        categories: parsedTw.categories,
      });
      fonts.push(...parsedTw.fonts);
    }

    // 3. Structured JSON / DTCG token files
    for (const relToken of files.tokenCandidateFiles) {
      const fullPath = path.join(this.rootPath, relToken);
      const readRes = this.security.safeReadFileDetailed(fullPath);
      if (!readRes.ok) {
        skippedFiles.push({ filePath: relToken, reason: readRes.reason, detail: readRes.detail });
        tokenFiles.push({
          filePath: relToken,
          format: 'unknown',
          status: 'invalid',
          tokenCount: 0,
          categories: emptyCategoryCounts(),
          error: `Unreadable token file (${readRes.reason})`,
        });
        continue;
      }

      try {
        const json = JSON.parse(readRes.content) as unknown;
        const inspected = inspectTokenJson(json);
        mergeCounts(byCategory, inspected.categories);
        tokenFiles.push({
          filePath: relToken,
          format: inspected.isDtcg ? 'dtcg-json' : 'json-tokens',
          status: inspected.isDtcg
            ? 'dtcg-compatible'
            : inspected.tokenCount > 0
              ? 'parsed'
              : 'candidate',
          tokenCount: inspected.tokenCount,
          categories: inspected.categories,
        });
      } catch (err) {
        warnings.push(`Malformed token file ${relToken}: ${(err as Error).message}`);
        tokenFiles.push({
          filePath: relToken,
          format: 'unknown',
          status: 'invalid',
          tokenCount: 0,
          categories: emptyCategoryCounts(),
          error: 'Invalid JSON syntax',
        });
      }
    }

    // 4. HTML font <link> references (static only, zero fetch)
    for (const relHtml of files.htmlFiles) {
      const fullPath = path.join(this.rootPath, relHtml);
      const readRes = this.security.safeReadFileDetailed(fullPath);
      if (!readRes.ok) {
        skippedFiles.push({ filePath: relHtml, reason: readRes.reason, detail: readRes.detail });
        continue;
      }
      const linkRegex =
        /<link\b[^>]*href=['"](https?:\/\/(?:fonts\.googleapis\.com|use\.typekit\.net|fonts\.bunny\.net)[^'"]+)['"][^>]*>/gi;
      let linkMatch: RegExpExecArray | null;
      while ((linkMatch = linkRegex.exec(readRes.content)) !== null) {
        const url = linkMatch[1] ?? '';
        const families = extractGoogleFontFamilies(url);
        for (const family of families) {
          fonts.push({
            family,
            source: 'html-link',
            location: { filePath: relHtml, line: lineNumberAt(readRes.content, linkMatch.index) },
            confidence: 'CONFIRMED',
            usageStatus: 'referenced',
          });
        }
      }
    }

    // 5. Font-related package dependencies
    const pkgFileRel = this.security.toRelativePath(path.join(appRoot, 'package.json'));
    const allDeps = { ...deps.direct, ...deps.devDependencies };
    for (const [pkgName, version] of Object.entries(allDeps)) {
      if (isFontPackageName(pkgName)) {
        fonts.push({
          family: pkgName,
          source: 'package-dependency',
          location: { filePath: pkgFileRel },
          confidence: 'CONFIRMED',
          usageStatus: 'referenced',
          detail: version,
        });
      }
    }

    // 6. Local font asset filenames (never read binary contents)
    for (const relFontAsset of files.fontAssetFiles) {
      const base = path.basename(relFontAsset, path.extname(relFontAsset));
      fonts.push({
        family: base,
        source: 'font-asset',
        location: { filePath: relFontAsset },
        confidence: 'PROBABLE',
        usageStatus: 'asset-only',
        detail: path.extname(relFontAsset).toLowerCase(),
      });
    }

    // Deterministic dedup of font declarations
    const seenFonts = new Set<string>();
    const dedupedFonts = fonts.filter((f) => {
      const key = `${f.source}:${f.family.toLowerCase()}:${f.location.filePath}:${f.location.line ?? 0}`;
      if (seenFonts.has(key)) return false;
      seenFonts.add(key);
      return true;
    });
    dedupedFonts.sort(
      (a, b) =>
        a.family.localeCompare(b.family) ||
        a.source.localeCompare(b.source) ||
        a.location.filePath.localeCompare(b.location.filePath),
    );

    const totalTokensDetected =
      byCategory.color +
      byCategory.typography +
      byCategory.spacing +
      byCategory.sizing +
      byCategory.radius +
      byCategory.shadow +
      byCategory.other;

    tokenFiles.sort((a, b) => a.filePath.localeCompare(b.filePath));

    return {
      hasTailwindV4Css,
      cssVariablesCount,
      mediaQueriesCount,
      containerQueriesCount,
      fonts: dedupedFonts,
      tokenSummary: {
        cssVariables: cssVariablesCount,
        tailwindThemeTokens,
        totalTokensDetected,
        byCategory,
        files: tokenFiles,
      },
      skippedFiles,
      warnings,
    };
  }
}

function findThemeBlockRanges(content: string): Array<[number, number]> {
  const ranges: Array<[number, number]> = [];
  const regex = /@theme\b[^{]*\{/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(content)) !== null) {
    let depth = 1;
    let i = match.index + match[0].length;
    while (i < content.length && depth > 0) {
      if (content[i] === '{') depth++;
      else if (content[i] === '}') depth--;
      i++;
    }
    ranges.push([match.index, i]);
  }
  return ranges;
}

function extractGoogleFontFamilies(url: string): string[] {
  const families: string[] = [];
  const familyRegex = /[?&]family=([^&:]+)/g;
  let m: RegExpExecArray | null;
  while ((m = familyRegex.exec(url)) !== null) {
    const raw = m[1] ?? '';
    for (const part of raw.split('|')) {
      const decoded = decodeURIComponent(part.replace(/\+/g, ' ')).split(':')[0]?.trim();
      if (decoded) families.push(decoded);
    }
  }
  if (families.length === 0) {
    families.push('external-font-stylesheet');
  }
  return families;
}

function parseTailwindConfigAst(
  relPath: string,
  content: string,
): { tokenCount: number; categories: TokenCategoryCounts; fonts: FontDeclaration[] } {
  const categories = emptyCategoryCounts();
  const fonts: FontDeclaration[] = [];
  let tokenCount = 0;

  const sourceFile = ts.createSourceFile(
    relPath,
    content,
    ts.ScriptTarget.Latest,
    true,
    relPath.endsWith('.ts') ? ts.ScriptKind.TS : ts.ScriptKind.JS,
  );

  const inspectThemeObject = (obj: ts.ObjectLiteralExpression): void => {
    for (const prop of obj.properties) {
      if (!ts.isPropertyAssignment(prop)) continue;
      const sectionName = prop.name.getText(sourceFile).replace(/['"]/g, '');

      if (sectionName === 'extend' && ts.isObjectLiteralExpression(prop.initializer)) {
        inspectThemeObject(prop.initializer);
        continue;
      }

      if (!ts.isObjectLiteralExpression(prop.initializer)) continue;

      if (sectionName === 'fontFamily') {
        for (const fontProp of prop.initializer.properties) {
          if (!ts.isPropertyAssignment(fontProp)) continue;
          const fontKey = fontProp.name.getText(sourceFile).replace(/['"]/g, '');
          tokenCount++;
          categories.typography++;

          let firstFamily = fontKey;
          if (ts.isArrayLiteralExpression(fontProp.initializer)) {
            const firstEl = fontProp.initializer.elements[0];
            if (firstEl && ts.isStringLiteral(firstEl)) {
              firstFamily = normalizeFontFamilyName(firstEl.text);
            }
          } else if (ts.isStringLiteral(fontProp.initializer)) {
            firstFamily = normalizeFontFamilyName(
              fontProp.initializer.text.split(',')[0] ?? fontProp.initializer.text,
            );
          }

          const { line } = sourceFile.getLineAndCharacterOfPosition(fontProp.getStart(sourceFile));
          fonts.push({
            family: firstFamily,
            source: 'tailwind-config',
            location: { filePath: relPath, line: line + 1 },
            confidence: 'CONFIRMED',
            usageStatus: 'declared',
            detail: `theme.fontFamily.${fontKey}`,
          });
        }
        continue;
      }

      const categoryMap: Record<string, keyof TokenCategoryCounts> = {
        colors: 'color',
        spacing: 'spacing',
        fontSize: 'typography',
        fontWeight: 'typography',
        lineHeight: 'typography',
        letterSpacing: 'typography',
        borderRadius: 'radius',
        boxShadow: 'shadow',
        screens: 'sizing',
      };
      const cat = categoryMap[sectionName];
      if (!cat) continue;

      const entries = prop.initializer.properties.filter(ts.isPropertyAssignment).length;
      tokenCount += entries;
      categories[cat] += entries;
    }
  };

  const visit = (node: ts.Node): void => {
    if (ts.isPropertyAssignment(node)) {
      const name = node.name.getText(sourceFile).replace(/['"]/g, '');
      if (name === 'theme' && ts.isObjectLiteralExpression(node.initializer)) {
        inspectThemeObject(node.initializer);
        return;
      }
    }
    ts.forEachChild(node, visit);
  };

  visit(sourceFile);
  return { tokenCount, categories, fonts };
}

function inspectTokenJson(data: unknown): {
  isDtcg: boolean;
  tokenCount: number;
  categories: TokenCategoryCounts;
} {
  const categories = emptyCategoryCounts();
  let isDtcg = false;
  let tokenCount = 0;

  const walk = (node: unknown, pathKey: string, inheritedType?: string, depth = 0): void => {
    if (depth > 12 || !node || typeof node !== 'object' || Array.isArray(node)) return;
    const record = node as Record<string, unknown>;
    const currentType = typeof record['$type'] === 'string' ? record['$type'] : inheritedType;

    if ('$value' in record) {
      isDtcg = true;
      tokenCount++;
      categories[classifyTokenName(pathKey, currentType)]++;
      return;
    }

    for (const [k, v] of Object.entries(record)) {
      if (k.startsWith('$')) continue;
      if (v && typeof v === 'object' && !Array.isArray(v)) {
        walk(v, pathKey ? `${pathKey}.${k}` : k, currentType, depth + 1);
      } else if (typeof v === 'string' || typeof v === 'number') {
        tokenCount++;
        categories[classifyTokenName(pathKey ? `${pathKey}.${k}` : k, currentType)]++;
      }
    }
  };

  walk(data, '');
  return { isDtcg, tokenCount, categories };
}
