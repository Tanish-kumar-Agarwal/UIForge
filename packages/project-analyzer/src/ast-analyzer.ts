import * as path from 'node:path';
import { createHash } from 'node:crypto';
import ts from 'typescript';
import {
  type DiscoveredRoute,
  type DiscoveredComponent,
  type DuplicatePattern,
  type FontDeclaration,
  type ResponsiveSignals,
  type AccessibilitySignals,
  type HardcodedDesignValues,
  type AnalysisFinding,
  type SkippedFile,
} from '@uiforge/contracts';
import type { SecurityBoundaryManager } from './security.js';

export interface AstAnalysisResult {
  routes: DiscoveredRoute[];
  components: DiscoveredComponent[];
  fonts: FontDeclaration[];
  duplicatePatterns: DuplicatePattern[];
  cssImportsCount: number;
  hasHashRouter: boolean;
  hasReactRouter: boolean;
  responsiveSignals: ResponsiveSignals;
  accessibilitySignals: AccessibilitySignals;
  hardcodedValues: HardcodedDesignValues;
  findings: AnalysisFinding[];
  skippedFiles: SkippedFile[];
  parseWarnings: string[];
}

interface InternalComponentRecord {
  name: string;
  filePath: string;
  exportType: DiscoveredComponent['exportType'];
  componentKind: NonNullable<DiscoveredComponent['componentKind']>;
  propsInterface?: string;
  propsShape: string[];
  bodyNode: ts.Node;
  renderedComponents: string[];
  importedModules: string[];
  fileImports: string[];
  hasInlineStyles: boolean;
  usesCssClasses: boolean;
  application?: string;
}

interface DuplicateOccurrence {
  filePath: string;
  line: number;
  column: number;
}

interface DuplicateBucket {
  kind: DuplicatePattern['kind'];
  matchType: DuplicatePattern['matchType'];
  fingerprint: string;
  summary: string;
  locations: DuplicateOccurrence[];
}

const MAX_JSX_NODES_PER_FILE = 500;
const MAX_UNIQUE_FINGERPRINTS = 4000;
const MAX_DUPLICATE_GROUPS = 25;

const SEMANTIC_TAG_SET = new Set([
  'header',
  'nav',
  'main',
  'article',
  'section',
  'footer',
  'aside',
  'figure',
  'figcaption',
]);

const TYPOGRAPHY_STYLE_PROPS = new Set([
  'fontSize',
  'fontWeight',
  'letterSpacing',
  'lineHeight',
  'font-size',
  'font-weight',
  'letter-spacing',
  'line-height',
]);

const NON_LABEL_INPUT_TYPES = new Set(['hidden', 'submit', 'reset', 'button', 'image']);

function shortHash(value: string): string {
  return createHash('sha256').update(value).digest('hex').slice(0, 12);
}

function isCssModuleOrStylesheet(specifier: string): boolean {
  return /\.(?:css|scss|sass|less)(?:\?.*)?$/i.test(specifier);
}

function joinRoutePaths(parent: string, child: string): string {
  if (!child || child === '/') return parent || '/';
  if (child.startsWith('/')) return child;
  const p = parent === '/' ? '' : parent.replace(/\/+$/, '');
  const c = child.replace(/^\/+/, '');
  return `${p}/${c}` || '/';
}

function extractInlinePropNames(typeNode: ts.TypeNode): string[] {
  if (!ts.isTypeLiteralNode(typeNode)) return [];
  const names: string[] = [];
  for (const member of typeNode.members) {
    if (ts.isPropertySignature(member) && member.name) {
      names.push(member.name.getText().replace(/['"]/g, ''));
    }
  }
  return names.sort();
}

function extractBindingPropNames(param: ts.ParameterDeclaration): string[] {
  if (!ts.isObjectBindingPattern(param.name)) return [];
  const names: string[] = [];
  for (const el of param.name.elements) {
    if (ts.isIdentifier(el.name)) {
      names.push(el.name.text);
    }
  }
  return names.sort();
}

function isReactComponentHeritage(node: ts.ClassDeclaration): boolean {
  if (!node.heritageClauses) return false;
  for (const clause of node.heritageClauses) {
    if (clause.token !== ts.SyntaxKind.ExtendsKeyword) continue;
    for (const type of clause.types) {
      const exprText = type.expression.getText();
      if (
        exprText === 'Component' ||
        exprText === 'PureComponent' ||
        exprText === 'React.Component' ||
        exprText === 'React.PureComponent'
      ) {
        return true;
      }
    }
  }
  return false;
}

function unwrapReactHocCall(
  expr: ts.Expression,
): { kind: 'memo' | 'forwardRef'; innerFn?: ts.ArrowFunction | ts.FunctionExpression } | null {
  if (!ts.isCallExpression(expr)) return null;
  const calleeText = expr.expression.getText();
  let kind: 'memo' | 'forwardRef' | null = null;
  if (calleeText === 'memo' || calleeText === 'React.memo') kind = 'memo';
  if (calleeText === 'forwardRef' || calleeText === 'React.forwardRef') kind = 'forwardRef';
  if (!kind) return null;

  const firstArg = expr.arguments[0];
  if (firstArg && (ts.isArrowFunction(firstArg) || ts.isFunctionExpression(firstArg))) {
    return { kind, innerFn: firstArg };
  }
  // Handle memo(forwardRef((props, ref) => ...))
  if (firstArg && ts.isCallExpression(firstArg)) {
    const nested = unwrapReactHocCall(firstArg);
    if (nested?.innerFn) {
      return { kind, innerFn: nested.innerFn };
    }
  }
  return { kind };
}

function hasAttribute(
  opening: ts.JsxOpeningLikeElement,
  attrName: string,
): { found: boolean; initializer?: ts.JsxAttributeValue } {
  for (const prop of opening.attributes.properties) {
    if (ts.isJsxAttribute(prop) && ts.isIdentifier(prop.name) && prop.name.text === attrName) {
      return { found: true, initializer: prop.initializer };
    }
  }
  return { found: false };
}

function hasSpreadAttribute(opening: ts.JsxOpeningLikeElement): boolean {
  return opening.attributes.properties.some(ts.isJsxSpreadAttribute);
}

function getStringAttrValue(
  opening: ts.JsxOpeningLikeElement,
  attrName: string,
): string | undefined {
  const attr = hasAttribute(opening, attrName);
  if (!attr.found || !attr.initializer) return undefined;
  if (ts.isStringLiteral(attr.initializer)) return attr.initializer.text;
  if (
    ts.isJsxExpression(attr.initializer) &&
    attr.initializer.expression &&
    ts.isStringLiteral(attr.initializer.expression)
  ) {
    return attr.initializer.expression.text;
  }
  return undefined;
}

function countJsxTree(node: ts.JsxElement | ts.JsxSelfClosingElement): number {
  let count = 1;
  if (ts.isJsxElement(node)) {
    for (const child of node.children) {
      if (ts.isJsxElement(child) || ts.isJsxSelfClosingElement(child)) {
        count += countJsxTree(child);
      }
    }
  }
  return count;
}

function serializeJsxNode(
  node: ts.JsxElement | ts.JsxSelfClosingElement,
  includeLiterals: boolean,
  depth = 0,
): string {
  if (depth > 6) return '...';
  const opening = ts.isJsxElement(node) ? node.openingElement : node;
  const tag = opening.tagName.getText();
  const attrs = opening.attributes.properties
    .map((p) => {
      if (ts.isJsxSpreadAttribute(p)) return '...';
      if (!ts.isIdentifier(p.name)) return '';
      if (!includeLiterals) return p.name.text;
      if (!p.initializer) return `${p.name.text}=true`;
      if (ts.isStringLiteral(p.initializer)) return `${p.name.text}="${p.initializer.text}"`;
      return `${p.name.text}={expr}`;
    })
    .filter((a) => a.length > 0)
    .sort()
    .join(',');

  if (ts.isJsxSelfClosingElement(node)) {
    return `<${tag}${attrs ? ' ' + attrs : ''}/>`;
  }

  const childrenParts: string[] = [];
  for (const child of node.children) {
    if (ts.isJsxElement(child) || ts.isJsxSelfClosingElement(child)) {
      childrenParts.push(serializeJsxNode(child, includeLiterals, depth + 1));
    } else if (includeLiterals && ts.isJsxText(child)) {
      const text = child.text.trim().replace(/\s+/g, ' ');
      if (text.length > 0) childrenParts.push(`"${text}"`);
    } else if (ts.isJsxExpression(child) && child.expression) {
      childrenParts.push('{expr}');
    }
  }

  return `<${tag}${attrs ? ' ' + attrs : ''}>${childrenParts.join('')}</${tag}>`;
}

function summarizeJsxSkeleton(node: ts.JsxElement | ts.JsxSelfClosingElement): string {
  const opening = ts.isJsxElement(node) ? node.openingElement : node;
  const tag = opening.tagName.getText();
  if (ts.isJsxSelfClosingElement(node)) return tag;
  const childTags: string[] = [];
  for (const child of node.children) {
    if (ts.isJsxElement(child)) {
      childTags.push(child.openingElement.tagName.getText());
    } else if (ts.isJsxSelfClosingElement(child)) {
      childTags.push(child.tagName.getText());
    }
    if (childTags.length >= 4) break;
  }
  return childTags.length > 0 ? `${tag} > [${childTags.join(', ')}]` : tag;
}

export class AstSourceAnalyzer {
  private readonly rootPath: string;
  private readonly security: SecurityBoundaryManager;

  constructor(rootPath: string, security: SecurityBoundaryManager) {
    this.rootPath = rootPath;
    this.security = security;
  }

  private generateFindingId(detector: string, relPath: string, line: number, code: string): string {
    const hash = createHash('sha256')
      .update(`${detector}:${relPath}:${line}:${code}`)
      .digest('hex');
    return `FND-${hash.slice(0, 8)}`;
  }

  /**
   * Analyzes discovered source files using the TypeScript Compiler API with
   * component-scoped dependency tracking, React Router/Next.js routing extraction,
   * next/font discovery, bounded structural duplicate detection, and a11y/token signals.
   */
  public analyzeSources(
    candidateSourceFiles: string[],
    targetApplication?: string,
    options: { isNextProject?: boolean } = {},
  ): AstAnalysisResult {
    const routes: DiscoveredRoute[] = [];
    const internalComponents: InternalComponentRecord[] = [];
    const fonts: FontDeclaration[] = [];
    const parseWarnings: string[] = [];
    const findings: AnalysisFinding[] = [];
    const skippedFiles: SkippedFile[] = [];

    const exactBuckets = new Map<string, DuplicateBucket>();
    const approxBuckets = new Map<string, DuplicateBucket>();

    let cssImportsCount = 0;
    let hasHashRouter = false;
    let hasReactRouter = false;

    let hasViewportMeta = false;
    const mediaQueriesCount = 0;
    let responsiveUtilityClassesCount = 0;

    let ariaAttributesCount = 0;
    let explicitRolesCount = 0;
    let semanticElementsCount = 0;
    let keyboardHandlersCount = 0;
    let buttonsWithoutTypeCount = 0;
    let imagesWithoutAltCount = 0;
    let divButtonsCount = 0;
    let inputsWithoutLabelCount = 0;

    let colorLiteralsCount = 0;
    let spacingLiteralsCount = 0;
    let typographyLiteralsCount = 0;
    const hardcodedSamples = new Set<string>();

    const recordDuplicate = (
      map: Map<string, DuplicateBucket>,
      kind: DuplicatePattern['kind'],
      matchType: DuplicatePattern['matchType'],
      fingerprint: string,
      summary: string,
      loc: DuplicateOccurrence,
    ): void => {
      const key = `${kind}:${matchType}:${fingerprint}`;
      const existing = map.get(key);
      if (existing) {
        // Avoid double counting exact same line/col
        if (
          !existing.locations.some(
            (l) => l.filePath === loc.filePath && l.line === loc.line && l.column === loc.column,
          )
        ) {
          existing.locations.push(loc);
        }
        return;
      }
      if (map.size >= MAX_UNIQUE_FINGERPRINTS) return;
      map.set(key, { kind, matchType, fingerprint, summary, locations: [loc] });
    };

    const normalizedApp = targetApplication
      ? targetApplication.replace(/\\/g, '/').replace(/\/+$/, '')
      : undefined;

    for (const relPath of candidateSourceFiles) {
      const limitState = this.security.checkLimitState();
      if (limitState) break;

      if (normalizedApp && !relPath.startsWith(normalizedApp + '/')) {
        continue;
      }

      const fullPath = path.join(this.rootPath, relPath);
      const readResult = this.security.safeReadFileDetailed(fullPath);
      if (!readResult.ok) {
        skippedFiles.push({
          filePath: relPath,
          reason: readResult.reason,
          detail: readResult.detail,
        });
        continue;
      }

      let contentToParse = readResult.content;
      const ext = path.extname(relPath).toLowerCase();
      let scriptKind = ts.ScriptKind.TSX;

      // Best-effort Vue/Svelte <script> extraction (template AST not compiled)
      if (ext === '.vue' || ext === '.svelte') {
        const scriptInfo = extractSfcScript(contentToParse);
        if (ext === '.svelte') {
          this.extractFileRoute(relPath, routes, normalizedApp, Boolean(options.isNextProject));
        }
        if (!scriptInfo) continue;
        contentToParse = scriptInfo.content;
        scriptKind = scriptInfo.isTs ? ts.ScriptKind.TS : ts.ScriptKind.JS;
      } else if (ext === '.ts') {
        scriptKind = ts.ScriptKind.TS;
      } else if (ext === '.js' || ext === '.mjs' || ext === '.cjs') {
        scriptKind = ts.ScriptKind.JS;
      } else if (ext === '.jsx') {
        scriptKind = ts.ScriptKind.JSX;
      }

      let sourceFile: ts.SourceFile;
      try {
        sourceFile = ts.createSourceFile(
          relPath,
          contentToParse,
          ts.ScriptTarget.Latest,
          true,
          scriptKind,
        );
      } catch (err) {
        parseWarnings.push(`Failed to parse ${relPath}: ${(err as Error).message}`);
        continue;
      }

      const diagnostics = (sourceFile as unknown as { parseDiagnostics?: ts.Diagnostic[] })
        .parseDiagnostics;
      if (diagnostics && diagnostics.length > 0) {
        parseWarnings.push(
          `Syntax issues in ${relPath} (${diagnostics.length} diagnostics); continuing in fault-tolerant mode.`,
        );
      }

      // 1. File-system Route Extraction
      if (ext !== '.svelte') {
        this.extractFileRoute(relPath, routes, normalizedApp, Boolean(options.isNextProject));
      }

      // 2. Parse file-level imports, import bindings, re-exports, default exports & type shapes
      const fileImports: string[] = [];
      const importBindings = new Map<string, string>(); // localIdentifier -> moduleSpecifier
      const nextFontBindings = new Map<string, string>(); // localIdentifier -> provider
      const defaultExportedNames = new Set<string>();
      const namedExportedNames = new Set<string>();
      const declaredTypeShapes = new Map<string, string[]>();
      const htmlForIds = new Set<string>();

      for (const stmt of sourceFile.statements) {
        if (ts.isImportDeclaration(stmt) && ts.isStringLiteral(stmt.moduleSpecifier)) {
          const specifier = stmt.moduleSpecifier.text;
          fileImports.push(specifier);
          if (isCssModuleOrStylesheet(specifier)) {
            cssImportsCount++;
          }
          if (specifier === 'react-router' || specifier === 'react-router-dom') {
            hasReactRouter = true;
          }
          const isNextFont = specifier === 'next/font/google' || specifier === 'next/font/local';

          const clause = stmt.importClause;
          if (clause) {
            if (clause.name) {
              importBindings.set(clause.name.text, specifier);
              if (specifier === 'next/font/local') {
                nextFontBindings.set(clause.name.text, 'local');
              }
            }
            if (clause.namedBindings) {
              if (ts.isNamespaceImport(clause.namedBindings)) {
                importBindings.set(clause.namedBindings.name.text, specifier);
              } else if (ts.isNamedImports(clause.namedBindings)) {
                for (const el of clause.namedBindings.elements) {
                  const localName = el.name.text;
                  const importedName = el.propertyName?.text ?? localName;
                  importBindings.set(localName, specifier);
                  if (isNextFont) {
                    nextFontBindings.set(localName, importedName);
                  }
                  if (
                    (specifier === 'react-router' || specifier === 'react-router-dom') &&
                    (importedName === 'HashRouter' || importedName === 'createHashRouter')
                  ) {
                    hasHashRouter = true;
                  }
                }
              }
            }
          }
        } else if (ts.isExportDeclaration(stmt)) {
          if (stmt.moduleSpecifier && ts.isStringLiteral(stmt.moduleSpecifier)) {
            fileImports.push(stmt.moduleSpecifier.text);
          } else if (stmt.exportClause && ts.isNamedExports(stmt.exportClause)) {
            for (const el of stmt.exportClause.elements) {
              const targetName = el.propertyName?.text ?? el.name.text;
              if (el.name.text === 'default') {
                defaultExportedNames.add(targetName);
              } else {
                namedExportedNames.add(targetName);
              }
            }
          }
        } else if (ts.isExportAssignment(stmt) && ts.isIdentifier(stmt.expression)) {
          defaultExportedNames.add(stmt.expression.text);
        } else if (ts.isInterfaceDeclaration(stmt)) {
          const propNames = stmt.members
            .filter(ts.isPropertySignature)
            .map((m) => m.name.getText(sourceFile).replace(/['"]/g, ''))
            .sort();
          declaredTypeShapes.set(stmt.name.text, propNames);
        } else if (ts.isTypeAliasDeclaration(stmt)) {
          declaredTypeShapes.set(stmt.name.text, extractInlinePropNames(stmt.type));
        }
      }

      const uniqueFileImports = Array.from(new Set(fileImports)).sort();

      // Collect static htmlFor ids for form-label checks
      const collectLabels = (node: ts.Node): void => {
        if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node)) {
          const opening = ts.isJsxElement(node) ? node.openingElement : node;
          if (opening.tagName.getText(sourceFile) === 'label') {
            const htmlFor = getStringAttrValue(opening, 'htmlFor');
            if (htmlFor) htmlForIds.add(htmlFor);
          }
        }
        ts.forEachChild(node, collectLabels);
      };
      collectLabels(sourceFile);

      // 3. Discover top-level component declarations with their AST body scope
      const fileComponents: InternalComponentRecord[] = [];
      const registerComponent = (
        name: string,
        exportType: DiscoveredComponent['exportType'],
        componentKind: NonNullable<DiscoveredComponent['componentKind']>,
        bodyNode: ts.Node,
        params?: ts.NodeArray<ts.ParameterDeclaration>,
      ): void => {
        let resolvedExport = exportType;
        if (defaultExportedNames.has(name)) resolvedExport = 'default';
        else if (resolvedExport === 'internal' && namedExportedNames.has(name)) {
          resolvedExport = 'named';
        }

        let propsInterface: string | undefined;
        let propsShape: string[] = [];
        const firstParam = params?.[0];
        if (firstParam) {
          if (firstParam.type) {
            if (
              ts.isTypeReferenceNode(firstParam.type) &&
              ts.isIdentifier(firstParam.type.typeName)
            ) {
              propsInterface = firstParam.type.typeName.text;
              propsShape = declaredTypeShapes.get(propsInterface) ?? [];
            } else if (ts.isTypeLiteralNode(firstParam.type)) {
              propsShape = extractInlinePropNames(firstParam.type);
            }
          }
          if (propsShape.length === 0) {
            propsShape = extractBindingPropNames(firstParam);
          }
        }

        fileComponents.push({
          name,
          filePath: relPath,
          exportType: resolvedExport,
          componentKind,
          propsInterface,
          propsShape,
          bodyNode,
          renderedComponents: [],
          importedModules: [],
          fileImports: uniqueFileImports,
          hasInlineStyles: false,
          usesCssClasses: false,
          application: normalizedApp,
        });
      };

      for (const stmt of sourceFile.statements) {
        if (ts.isFunctionDeclaration(stmt) && stmt.name && /^[A-Z]/.test(stmt.name.text)) {
          const isDefault = Boolean(
            stmt.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword) &&
            stmt.modifiers?.some((m) => m.kind === ts.SyntaxKind.DefaultKeyword),
          );
          const isNamed = Boolean(
            stmt.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword) && !isDefault,
          );
          registerComponent(
            stmt.name.text,
            isDefault ? 'default' : isNamed ? 'named' : 'internal',
            'function',
            stmt,
            stmt.parameters,
          );
        } else if (
          ts.isClassDeclaration(stmt) &&
          stmt.name &&
          /^[A-Z]/.test(stmt.name.text) &&
          isReactComponentHeritage(stmt)
        ) {
          const isDefault = Boolean(
            stmt.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword) &&
            stmt.modifiers?.some((m) => m.kind === ts.SyntaxKind.DefaultKeyword),
          );
          const isNamed = Boolean(
            stmt.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword) && !isDefault,
          );
          registerComponent(
            stmt.name.text,
            isDefault ? 'default' : isNamed ? 'named' : 'internal',
            'class',
            stmt,
          );
        } else if (ts.isVariableStatement(stmt)) {
          const isNamed = Boolean(
            stmt.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword),
          );
          for (const decl of stmt.declarationList.declarations) {
            if (!ts.isIdentifier(decl.name) || !/^[A-Z]/.test(decl.name.text)) continue;
            if (!decl.initializer) continue;

            if (ts.isArrowFunction(decl.initializer) || ts.isFunctionExpression(decl.initializer)) {
              registerComponent(
                decl.name.text,
                isNamed ? 'named' : 'internal',
                'arrow',
                decl.initializer,
                decl.initializer.parameters,
              );
            } else {
              const hoc = unwrapReactHocCall(decl.initializer);
              if (hoc) {
                registerComponent(
                  decl.name.text,
                  isNamed ? 'named' : 'internal',
                  hoc.kind,
                  decl.initializer,
                  hoc.innerFn?.parameters,
                );
              }
            }
          }
        }
      }

      // Compute component-scoped imports & rendered child components
      for (const comp of fileComponents) {
        const scopedRendered = new Set<string>();
        const scopedImports = new Set<string>();
        let hasInlineStyles = false;
        let usesCssClasses = false;

        const visitScope = (node: ts.Node): void => {
          if (ts.isIdentifier(node)) {
            const boundMod = importBindings.get(node.text);
            if (boundMod) {
              scopedImports.add(boundMod);
            }
          }
          if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node)) {
            const opening = ts.isJsxElement(node) ? node.openingElement : node;
            const tagName = opening.tagName.getText(sourceFile);
            if (/^[A-Z]/.test(tagName) && tagName !== comp.name) {
              scopedRendered.add(tagName);
            }
            if (hasAttribute(opening, 'style').found) hasInlineStyles = true;
            if (hasAttribute(opening, 'className').found) usesCssClasses = true;
          }
          ts.forEachChild(node, visitScope);
        };
        visitScope(comp.bodyNode);

        comp.renderedComponents = Array.from(scopedRendered).sort();
        comp.importedModules = Array.from(scopedImports).sort();
        comp.hasInlineStyles = hasInlineStyles;
        comp.usesCssClasses = usesCssClasses;
        internalComponents.push(comp);
      }

      // Fallback component record for TSX/JSX component files without top-level named match
      if (
        fileComponents.length === 0 &&
        ['.tsx', '.jsx'].includes(ext) &&
        !/\.(test|spec)\.[tj]sx?$/.test(relPath) &&
        !path.basename(relPath).startsWith('_')
      ) {
        const fallbackName = path.basename(relPath, ext);
        if (/^[A-Z]/.test(fallbackName)) {
          const fallbackRendered = new Set<string>();
          let fallbackInline = false;
          let fallbackClasses = false;
          const scanFallback = (node: ts.Node): void => {
            if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node)) {
              const opening = ts.isJsxElement(node) ? node.openingElement : node;
              const tag = opening.tagName.getText(sourceFile);
              if (/^[A-Z]/.test(tag)) fallbackRendered.add(tag);
              if (hasAttribute(opening, 'style').found) fallbackInline = true;
              if (hasAttribute(opening, 'className').found) fallbackClasses = true;
            }
            ts.forEachChild(node, scanFallback);
          };
          scanFallback(sourceFile);
          internalComponents.push({
            name: fallbackName,
            filePath: relPath,
            exportType: 'default',
            componentKind: 'function',
            propsShape: [],
            bodyNode: sourceFile,
            renderedComponents: Array.from(fallbackRendered).sort(),
            importedModules: uniqueFileImports,
            fileImports: uniqueFileImports,
            hasInlineStyles: fallbackInline,
            usesCssClasses: fallbackClasses,
            application: normalizedApp,
          });
        }
      }

      // 4. Whole-file AST traversal for React Router, next/font, duplicates, a11y, responsive & literals
      let jsxNodesVisited = 0;

      const visit = (node: ts.Node, parentRoutePath: string, insideLabel: boolean): void => {
        // next/font call sites: const inter = Inter({ subsets: ['latin'] })
        if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
          const fnName = node.expression.text;
          const fontProvider = nextFontBindings.get(fnName);
          if (fontProvider) {
            const { line } = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile));
            let family = fontProvider === 'local' ? 'local-font' : fontProvider.replace(/_/g, ' ');
            const arg0 = node.arguments[0];
            if (fontProvider === 'local' && arg0 && ts.isObjectLiteralExpression(arg0)) {
              const srcProp = arg0.properties.find(
                (p): p is ts.PropertyAssignment =>
                  ts.isPropertyAssignment(p) &&
                  p.name.getText(sourceFile).replace(/['"]/g, '') === 'src',
              );
              if (srcProp && ts.isStringLiteral(srcProp.initializer)) {
                family = path.basename(
                  srcProp.initializer.text,
                  path.extname(srcProp.initializer.text),
                );
              }
            }
            fonts.push({
              family,
              source: 'next-font',
              location: { filePath: relPath, line: line + 1 },
              confidence: 'CONFIRMED',
              usageStatus: 'imported',
              detail: fontProvider === 'local' ? 'next/font/local' : 'next/font/google',
            });
          }

          // React Router static route object arrays: createBrowserRouter([...]), createHashRouter([...]), useRoutes([...])
          if (
            fnName === 'createBrowserRouter' ||
            fnName === 'createHashRouter' ||
            fnName === 'useRoutes'
          ) {
            hasReactRouter = true;
            if (fnName === 'createHashRouter') hasHashRouter = true;
            const arg0 = node.arguments[0];
            if (arg0 && ts.isArrayLiteralExpression(arg0)) {
              extractReactRouterObjects(arg0, '', relPath, routes, normalizedApp);
            }
          }
        }

        // JSX Elements
        if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node)) {
          jsxNodesVisited++;
          const opening = ts.isJsxElement(node) ? node.openingElement : node;
          const tagName = opening.tagName.getText(sourceFile);
          const { line, character } = sourceFile.getLineAndCharacterOfPosition(
            opening.getStart(sourceFile),
          );
          const loc: DuplicateOccurrence = {
            filePath: relPath,
            line: line + 1,
            column: character + 1,
          };

          // React Router JSX <Route path="..." /> / <Route index />
          let nextParentRoutePath = parentRoutePath;
          if (tagName === 'Route' && hasReactRouter) {
            const pathAttr = getStringAttrValue(opening, 'path');
            const isIndex = hasAttribute(opening, 'index').found;
            if (pathAttr) {
              const joined = joinRoutePaths(parentRoutePath, pathAttr);
              nextParentRoutePath = joined;
              routes.push({
                routePath: joined,
                filePath: relPath,
                type: 'page',
                routerType: 'react-router',
                hasDynamicSegments: joined.includes(':'),
                isCatchAll: joined.includes('*'),
                classification: 'confirmed-route',
                application: normalizedApp,
              });
            } else if (isIndex) {
              routes.push({
                routePath: parentRoutePath || '/',
                filePath: relPath,
                type: 'page',
                routerType: 'react-router',
                hasDynamicSegments: (parentRoutePath || '/').includes(':'),
                classification: 'confirmed-route',
                application: normalizedApp,
              });
            }
          }

          if (SEMANTIC_TAG_SET.has(tagName.toLowerCase())) {
            semanticElementsCount++;
          }

          // Viewport meta check
          if (tagName === 'meta') {
            const nameVal = getStringAttrValue(opening, 'name');
            if (nameVal?.toLowerCase() === 'viewport') {
              hasViewportMeta = true;
            }
          }

          const spreadPresent = hasSpreadAttribute(opening);
          let hasTypeAttr = false;
          let hasRoleAttr = false;
          let hasOnClick = false;
          let hasAltAttr = false;
          let hasKeyboardHandler = false;
          let hasAriaLabel = false;
          let inputType: string | undefined;
          let elementId: string | undefined;
          let hasPlaceholder = false;

          for (const prop of opening.attributes.properties) {
            if (ts.isJsxAttribute(prop) && ts.isIdentifier(prop.name)) {
              const attrName = prop.name.text;

              if (attrName.startsWith('aria-')) {
                ariaAttributesCount++;
                if (attrName === 'aria-label' || attrName === 'aria-labelledby') {
                  hasAriaLabel = true;
                }
              }
              if (attrName === 'role') {
                explicitRolesCount++;
                hasRoleAttr = true;
              }
              if (attrName === 'type') {
                hasTypeAttr = true;
                if (prop.initializer && ts.isStringLiteral(prop.initializer)) {
                  inputType = prop.initializer.text.toLowerCase();
                }
              }
              if (attrName === 'id' && prop.initializer && ts.isStringLiteral(prop.initializer)) {
                elementId = prop.initializer.text;
              }
              if (attrName === 'placeholder') {
                hasPlaceholder = true;
              }
              if (attrName === 'onClick') hasOnClick = true;
              if (attrName === 'alt') hasAltAttr = true;
              if (
                attrName === 'onKeyDown' ||
                attrName === 'onKeyUp' ||
                attrName === 'onKeyPress' ||
                attrName === 'tabIndex'
              ) {
                keyboardHandlersCount++;
                hasKeyboardHandler = true;
              }

              if (
                attrName === 'className' &&
                prop.initializer &&
                ts.isStringLiteral(prop.initializer)
              ) {
                const classVal = prop.initializer.text;
                const responsiveMatches = classVal.match(/(?:^|\s)(?:sm|md|lg|xl|2xl):/g);
                if (responsiveMatches) {
                  responsiveUtilityClassesCount += responsiveMatches.length;
                }

                // Duplicate design-value class combination (>= 4 utility tokens)
                if (jsxNodesVisited <= MAX_JSX_NODES_PER_FILE) {
                  const tokens = Array.from(
                    new Set(classVal.split(/\s+/).filter((t) => t.length > 0)),
                  ).sort();
                  if (tokens.length >= 4) {
                    const fp = shortHash(tokens.join(' '));
                    recordDuplicate(
                      exactBuckets,
                      'design-value-combination',
                      'EXACT',
                      fp,
                      `className(${tokens.length} tokens: ${tokens.slice(0, 4).join(' ')})`,
                      loc,
                    );
                  }
                }
              }

              // Inline style object inspection & duplicate detection
              if (
                attrName === 'style' &&
                prop.initializer &&
                ts.isJsxExpression(prop.initializer) &&
                prop.initializer.expression &&
                ts.isObjectLiteralExpression(prop.initializer.expression)
              ) {
                const stylePairs: string[] = [];
                for (const propElement of prop.initializer.expression.properties) {
                  if (!ts.isPropertyAssignment(propElement) || !propElement.initializer) continue;
                  const styleKey = propElement.name.getText(sourceFile).replace(/['"]/g, '');
                  const rawVal = propElement.initializer.getText(sourceFile).replace(/['"]/g, '');
                  stylePairs.push(`${styleKey}:${rawVal}`);

                  this.inspectLiteralValue(
                    styleKey,
                    rawVal,
                    hardcodedSamples,
                    () => colorLiteralsCount++,
                    () => spacingLiteralsCount++,
                    () => typographyLiteralsCount++,
                  );
                }

                if (jsxNodesVisited <= MAX_JSX_NODES_PER_FILE && stylePairs.length >= 2) {
                  const sorted = stylePairs.sort();
                  const styleKeys = sorted.map((p) => p.split(':')[0] ?? '').sort();
                  recordDuplicate(
                    exactBuckets,
                    'inline-style',
                    'EXACT',
                    shortHash(sorted.join(';')),
                    `style{${styleKeys.join(', ')}}`,
                    loc,
                  );
                }
              } else if (
                prop.initializer &&
                ts.isStringLiteral(prop.initializer) &&
                (attrName === 'fill' || attrName === 'stroke' || attrName === 'color')
              ) {
                this.inspectLiteralValue(
                  attrName,
                  prop.initializer.text,
                  hardcodedSamples,
                  () => colorLiteralsCount++,
                  () => spacingLiteralsCount++,
                  () => typographyLiteralsCount++,
                );
              }
            }
          }

          // Bounded AST structural duplication (JSX subtrees & component compositions)
          if (jsxNodesVisited <= MAX_JSX_NODES_PER_FILE) {
            const treeSize = countJsxTree(node);
            if (treeSize >= 3) {
              const exactSer = serializeJsxNode(node, true);
              const approxSer = serializeJsxNode(node, false);
              const summary = summarizeJsxSkeleton(node);
              recordDuplicate(
                exactBuckets,
                'jsx-subtree',
                'EXACT',
                shortHash(exactSer),
                summary,
                loc,
              );
              recordDuplicate(
                approxBuckets,
                'jsx-subtree',
                'APPROXIMATE',
                shortHash(approxSer),
                summary,
                loc,
              );
            }

            if (ts.isJsxElement(node)) {
              const childComponents: string[] = [];
              for (const child of node.children) {
                const childTag = ts.isJsxElement(child)
                  ? child.openingElement.tagName.getText(sourceFile)
                  : ts.isJsxSelfClosingElement(child)
                    ? child.tagName.getText(sourceFile)
                    : '';
                if (/^[A-Z]/.test(childTag)) {
                  childComponents.push(childTag);
                }
              }
              if (childComponents.length >= 2) {
                const compKey = `${tagName}>[${childComponents.join(',')}]`;
                recordDuplicate(
                  exactBuckets,
                  'component-composition',
                  'EXACT',
                  shortHash(compKey),
                  `${tagName} > [${childComponents.slice(0, 4).join(', ')}]`,
                  loc,
                );
              }
            }
          }

          // Accessibility signals (never claimed as WCAG compliance proof)
          if (tagName === 'button' && !hasTypeAttr) {
            buttonsWithoutTypeCount++;
            findings.push({
              id: this.generateFindingId('ast:a11y', relPath, line + 1, 'missing-button-type'),
              detector: 'ast:jsx-accessibility',
              nature: 'INFERRED_SIGNAL',
              category: 'ACCESSIBILITY',
              severity: 'MODERATE',
              title: '<button> element missing explicit type attribute',
              description:
                'HTML buttons default to type="submit" inside form contexts. Specify type="button" for action triggers to prevent unintended form submission.',
              location: { filePath: relPath, line: line + 1, column: character + 1 },
              evidence: [
                'node:<button>',
                'missingAttribute:type',
                ...(spreadPresent ? ['spreadProps:present'] : []),
              ],
              confidence: spreadPresent ? 'PROBABLE' : 'CONFIRMED',
              limitations: spreadPresent
                ? 'Element spreads props; type attribute may be supplied dynamically.'
                : 'Static signal only; confirm whether the button is intended to submit an enclosing form.',
            });
          }

          if ((tagName === 'div' || tagName === 'span') && hasOnClick && !hasRoleAttr) {
            divButtonsCount++;
            findings.push({
              id: this.generateFindingId('ast:a11y', relPath, line + 1, 'div-button-inaccessible'),
              detector: 'ast:jsx-accessibility',
              nature: 'DETECTED_FACT',
              category: 'ACCESSIBILITY',
              severity: 'CRITICAL',
              title: 'Inaccessible interactive non-semantic element',
              description: `A <${tagName}> element has an onClick handler without an explicit ARIA role${hasKeyboardHandler ? '' : ' or keyboard handler'}, impairing screen reader and keyboard accessibility.`,
              location: { filePath: relPath, line: line + 1, column: character + 1 },
              antiPatternId: 'ANTI-A11Y-002',
              evidence: [
                `node:<${tagName}>`,
                'attribute:onClick',
                'missingAttribute:role',
                ...(hasKeyboardHandler ? [] : ['missingHandler:keyboard']),
              ],
              confidence: spreadPresent ? 'PROBABLE' : 'CONFIRMED',
              limitations: spreadPresent
                ? 'Element spreads props; role or keyboard handlers may be supplied dynamically.'
                : 'Static AST check; runtime event delegation and assistive-tech behavior are not tested.',
            });
          }

          if (tagName === 'img' && !hasAltAttr) {
            imagesWithoutAltCount++;
            findings.push({
              id: this.generateFindingId('ast:a11y', relPath, line + 1, 'img-missing-alt'),
              detector: 'ast:jsx-accessibility',
              nature: 'DETECTED_FACT',
              category: 'ACCESSIBILITY',
              severity: 'SERIOUS',
              title: 'Image element missing alt attribute',
              description:
                'Every <img> element should provide an alt attribute describing the image or alt="" for decorative images (WCAG 2.2 SC 1.1.1).',
              location: { filePath: relPath, line: line + 1, column: character + 1 },
              evidence: [
                'node:<img>',
                'missingAttribute:alt',
                ...(spreadPresent ? ['spreadProps:present'] : []),
              ],
              confidence: spreadPresent ? 'PROBABLE' : 'CONFIRMED',
              limitations: spreadPresent
                ? 'Element spreads props; alt attribute may be supplied dynamically.'
                : 'Static signal only; alt text quality requires human review.',
            });
          }

          if (
            (tagName === 'input' || tagName === 'select' || tagName === 'textarea') &&
            !NON_LABEL_INPUT_TYPES.has(inputType ?? '') &&
            !insideLabel &&
            !hasAriaLabel &&
            !(elementId && htmlForIds.has(elementId))
          ) {
            inputsWithoutLabelCount++;
            findings.push({
              id: this.generateFindingId('ast:a11y', relPath, line + 1, 'input-missing-label'),
              detector: 'ast:jsx-accessibility',
              nature: 'INFERRED_SIGNAL',
              category: 'ACCESSIBILITY',
              severity: hasPlaceholder ? 'SERIOUS' : 'MODERATE',
              title: hasPlaceholder
                ? 'Form control uses placeholder without an associated label'
                : 'Form control missing statically detectable label',
              description: hasPlaceholder
                ? 'Placeholder text is not a substitute for an accessible label. Associate a visible <label htmlFor="..."> or ARIA labeling attribute.'
                : 'No enclosing <label>, matching htmlFor id, aria-label, or aria-labelledby was detected statically.',
              location: { filePath: relPath, line: line + 1, column: character + 1 },
              ...(hasPlaceholder && !spreadPresent ? { antiPatternId: 'ANTI-A11Y-003' } : {}),
              evidence: [
                `node:<${tagName}>`,
                ...(hasPlaceholder ? ['attribute:placeholder'] : []),
                'missingAssociation:label',
              ],
              confidence: spreadPresent ? 'PROBABLE' : 'CONFIRMED',
              limitations:
                'Labels provided via custom wrapper components, external files, or dynamic props cannot be resolved statically.',
            });
          }

          const nextInsideLabel = insideLabel || tagName === 'label';
          ts.forEachChild(node, (child) => visit(child, nextParentRoutePath, nextInsideLabel));
          return;
        }

        ts.forEachChild(node, (child) => visit(child, parentRoutePath, insideLabel));
      };

      visit(sourceFile, '', false);
    }

    // 5. Resolve component-level local vs unresolved relationships
    const knownComponentNames = new Set(internalComponents.map((c) => c.name));
    const componentsByFile = new Map<string, Set<string>>();
    for (const comp of internalComponents) {
      let set = componentsByFile.get(comp.filePath);
      if (!set) {
        set = new Set();
        componentsByFile.set(comp.filePath, set);
      }
      set.add(comp.name);
    }

    const components: DiscoveredComponent[] = internalComponents.map((comp) => {
      const sameFile = componentsByFile.get(comp.filePath) ?? new Set<string>();
      const localDependencies: string[] = [];
      const unresolvedDependencies: string[] = [];
      const hasRelativeImport = comp.importedModules.some(
        (m) => m.startsWith('./') || m.startsWith('../') || m.startsWith('@/'),
      );

      for (const child of comp.renderedComponents) {
        if (sameFile.has(child) || (knownComponentNames.has(child) && hasRelativeImport)) {
          localDependencies.push(child);
        } else {
          unresolvedDependencies.push(child);
        }
      }

      return {
        name: comp.name,
        filePath: comp.filePath,
        exportType: comp.exportType,
        componentKind: comp.componentKind,
        propsInterface: comp.propsInterface,
        propsShape: comp.propsShape.length > 0 ? comp.propsShape : undefined,
        renderedComponents: comp.renderedComponents,
        importedModules: comp.importedModules,
        fileImports: comp.fileImports,
        localDependencies: localDependencies.sort(),
        unresolvedDependencies: unresolvedDependencies.sort(),
        hasInlineStyles: comp.hasInlineStyles,
        usesCssClasses: comp.usesCssClasses,
        application: comp.application,
      };
    });

    // 6. Finalize duplicate pattern groups (exact first; suppress redundant identical-coordinate approx groups)
    const duplicatePatterns: DuplicatePattern[] = [];
    const exactCoordKeys = new Set<string>();

    const exactGroups = Array.from(exactBuckets.values())
      .filter((b) => b.locations.length >= 2)
      .sort(
        (a, b) =>
          b.locations.length - a.locations.length ||
          a.kind.localeCompare(b.kind) ||
          a.fingerprint.localeCompare(b.fingerprint),
      );

    for (const group of exactGroups) {
      if (duplicatePatterns.length >= MAX_DUPLICATE_GROUPS) break;
      const sortedLocs = group.locations.sort(
        (a, b) => a.filePath.localeCompare(b.filePath) || a.line - b.line || a.column - b.column,
      );
      const coordKey = `${group.kind}:${sortedLocs.map((l) => `${l.filePath}:${l.line}`).join('|')}`;
      exactCoordKeys.add(coordKey);
      duplicatePatterns.push({
        id: `DUP-${group.fingerprint.slice(0, 8)}`,
        kind: group.kind,
        matchType: 'EXACT',
        fingerprint: group.fingerprint,
        summary: group.summary,
        occurrenceCount: sortedLocs.length,
        locations: sortedLocs.slice(0, 10),
      });
    }

    const approxGroups = Array.from(approxBuckets.values())
      .filter((b) => b.locations.length >= 2)
      .sort(
        (a, b) =>
          b.locations.length - a.locations.length ||
          a.kind.localeCompare(b.kind) ||
          a.fingerprint.localeCompare(b.fingerprint),
      );

    for (const group of approxGroups) {
      if (duplicatePatterns.length >= MAX_DUPLICATE_GROUPS) break;
      const sortedLocs = group.locations.sort(
        (a, b) => a.filePath.localeCompare(b.filePath) || a.line - b.line || a.column - b.column,
      );
      const coordKey = `${group.kind}:${sortedLocs.map((l) => `${l.filePath}:${l.line}`).join('|')}`;
      if (exactCoordKeys.has(coordKey)) continue;
      duplicatePatterns.push({
        id: `DUP-${group.fingerprint.slice(0, 8)}`,
        kind: group.kind,
        matchType: 'APPROXIMATE',
        fingerprint: group.fingerprint,
        summary: group.summary,
        occurrenceCount: sortedLocs.length,
        locations: sortedLocs.slice(0, 10),
      });
    }

    // Deduplicate routes deterministically
    const seenRoutes = new Set<string>();
    const dedupedRoutes = routes.filter((r) => {
      const key = `${r.routerType}:${r.type}:${r.routePath}:${r.filePath}`;
      if (seenRoutes.has(key)) return false;
      seenRoutes.add(key);
      return true;
    });

    return {
      routes: dedupedRoutes.sort(
        (a, b) => a.routePath.localeCompare(b.routePath) || a.filePath.localeCompare(b.filePath),
      ),
      components: components.sort(
        (a, b) => a.name.localeCompare(b.name) || a.filePath.localeCompare(b.filePath),
      ),
      fonts,
      duplicatePatterns,
      cssImportsCount,
      hasHashRouter,
      hasReactRouter,
      responsiveSignals: {
        hasViewportMeta,
        mediaQueriesCount,
        responsiveUtilityClassesCount,
      },
      accessibilitySignals: {
        ariaAttributesCount,
        explicitRolesCount,
        semanticElementsCount,
        keyboardHandlersCount,
        buttonsWithoutTypeCount,
        imagesWithoutAltCount,
        divButtonsCount,
        inputsWithoutLabelCount,
      },
      hardcodedValues: {
        colorLiteralsCount,
        spacingLiteralsCount,
        typographyLiteralsCount,
        samples: Array.from(hardcodedSamples).sort().slice(0, 10),
      },
      findings: findings.sort((a, b) => a.id.localeCompare(b.id)),
      skippedFiles,
      parseWarnings: Array.from(new Set(parseWarnings)).sort(),
    };
  }

  private extractFileRoute(
    relPath: string,
    routes: DiscoveredRoute[],
    targetApplication: string | undefined,
    isNextProject: boolean,
  ): void {
    const normalized = relPath.replace(/\\/g, '/');
    const appRel =
      targetApplication && normalized.startsWith(targetApplication + '/')
        ? normalized.slice(targetApplication.length + 1)
        : normalized;

    // 1. Next.js App Router: app/**/page.*, layout.*, route.*
    if (appRel.includes('/app/') || appRel.startsWith('app/')) {
      const parts = appRel.split('/app/');
      const routeSubPath =
        parts.length > 1 && parts[1] !== undefined ? parts[1] : appRel.replace(/^app\//, '');
      const basename = path.basename(routeSubPath);

      let type: DiscoveredRoute['type'] | null = null;
      if (/^page\.[tj]sx?$/.test(basename)) type = 'page';
      else if (/^layout\.[tj]sx?$/.test(basename)) type = 'layout';
      else if (/^route\.[tj]s$/.test(basename)) type = 'route-handler';

      if (type) {
        const dirName = path.dirname(routeSubPath);
        const rawSegments = dirName === '.' ? [] : dirName.split('/').filter((s) => s.length > 0);
        const routeGroups = rawSegments.filter((s) => /^\([^)]+\)$/.test(s));
        const urlSegments = rawSegments.filter((s) => !/^\([^)]+\)$/.test(s) && !s.startsWith('@'));
        const routePattern = urlSegments.length > 0 ? '/' + urlSegments.join('/') : '/';
        const isOptionalCatchAll = /\[\[\.\.\.[^\]]+\]\]/.test(routePattern);
        const isCatchAll = !isOptionalCatchAll && /\[\.\.\.[^\]]+\]/.test(routePattern);
        const hasDynamicSegments = /\[.+\]/.test(routePattern);

        routes.push({
          routePath: routePattern,
          filePath: relPath,
          type,
          routerType: 'app-router',
          hasDynamicSegments,
          isCatchAll: isCatchAll || undefined,
          isOptionalCatchAll: isOptionalCatchAll || undefined,
          routeGroup: routeGroups.length > 0 ? routeGroups.join('/') : undefined,
          classification: 'confirmed-route',
          application: targetApplication,
        });
      }
      return;
    }

    // 2. SvelteKit routes: routes/**/+page.svelte, +layout.svelte, +server.*
    if (appRel.includes('/routes/') || appRel.startsWith('routes/')) {
      const parts = appRel.split('/routes/');
      const routeSubPath =
        parts.length > 1 && parts[1] !== undefined ? parts[1] : appRel.replace(/^routes\//, '');
      const basename = path.basename(routeSubPath);
      let type: DiscoveredRoute['type'] | null = null;
      if (basename === '+page.svelte') type = 'page';
      else if (basename === '+layout.svelte') type = 'layout';
      else if (/^\+server\.[tj]s$/.test(basename)) type = 'route-handler';

      if (type) {
        const dirName = path.dirname(routeSubPath);
        const rawSegments = dirName === '.' ? [] : dirName.split('/').filter((s) => s.length > 0);
        const routeGroups = rawSegments.filter((s) => /^\([^)]+\)$/.test(s));
        const urlSegments = rawSegments.filter((s) => !/^\([^)]+\)$/.test(s));
        const routePattern = urlSegments.length > 0 ? '/' + urlSegments.join('/') : '/';
        routes.push({
          routePath: routePattern,
          filePath: relPath,
          type,
          routerType: 'file-system',
          hasDynamicSegments: /\[.+\]/.test(routePattern),
          isCatchAll: /\[\.\.\.[^\]]+\]/.test(routePattern) || undefined,
          routeGroup: routeGroups.length > 0 ? routeGroups.join('/') : undefined,
          classification: 'confirmed-route',
          application: targetApplication,
        });
        return;
      }
    }

    // 3. Pages Router (Next.js) or generic pages/views directory
    const isPages = appRel.includes('/pages/') || appRel.startsWith('pages/');
    const isViews = !isPages && (appRel.includes('/views/') || appRel.startsWith('views/'));
    if (isPages || isViews) {
      const marker = isPages ? '/pages/' : '/views/';
      const leadRegex = isPages ? /^pages\// : /^views\//;
      const parts = appRel.split(marker);
      const routeSubPath =
        parts.length > 1 && parts[1] !== undefined ? parts[1] : appRel.replace(leadRegex, '');
      const ext = path.extname(routeSubPath);
      const withoutExt = routeSubPath.slice(0, -ext.length);
      const base = path.basename(withoutExt);

      if (!base.startsWith('_') && !withoutExt.includes('.test') && !withoutExt.includes('.spec')) {
        let routePattern = '/' + withoutExt;
        if (routePattern.endsWith('/index')) {
          routePattern = routePattern.slice(0, -6) || '/';
        }
        const isOptionalCatchAll = /\[\[\.\.\.[^\]]+\]\]/.test(routePattern);
        const isCatchAll = !isOptionalCatchAll && /\[\.\.\.[^\]]+\]/.test(routePattern);
        const hasDynamicSegments = /\[.+\]/.test(routePattern);

        routes.push({
          routePath: routePattern,
          filePath: relPath,
          type: isPages && withoutExt.startsWith('api/') ? 'api' : 'page',
          routerType: isNextProject && isPages ? 'pages-router' : 'file-system',
          hasDynamicSegments,
          isCatchAll: isCatchAll || undefined,
          isOptionalCatchAll: isOptionalCatchAll || undefined,
          classification: isNextProject && isPages ? 'confirmed-route' : 'inferred-candidate',
          application: targetApplication,
        });
      }
    }
  }

  private inspectLiteralValue(
    propName: string,
    val: string,
    samples: Set<string>,
    onColor: () => void,
    onSpacing: () => void,
    onTypography: () => void,
  ): void {
    const trimmed = val.trim();

    if (TYPOGRAPHY_STYLE_PROPS.has(propName)) {
      if (/^\d+(?:\.\d+)?(?:px|rem|em)?$/i.test(trimmed)) {
        onTypography();
        samples.add(`${propName}:${trimmed}`);
        return;
      }
    }

    if (/^#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(trimmed)) {
      onColor();
      samples.add(trimmed);
    } else if (/^(?:rgb|rgba|hsl|hsla)\(/i.test(trimmed)) {
      onColor();
      samples.add(trimmed);
    } else if (/^\d+(?:\.\d+)?px$/i.test(trimmed) && parseInt(trimmed, 10) > 4) {
      onSpacing();
      samples.add(trimmed);
    }
  }
}

function extractSfcScript(content: string): { content: string; isTs: boolean } | null {
  const match = content.match(/<script\b([^>]*)>([\s\S]*?)<\/script>/i);
  if (!match || typeof match[2] !== 'string') return null;
  const attrs = match[1] ?? '';
  return {
    content: match[2],
    isTs: /lang\s*=\s*['"]ts['"]/i.test(attrs),
  };
}

function extractReactRouterObjects(
  arrayNode: ts.ArrayLiteralExpression,
  parentPath: string,
  relPath: string,
  routes: DiscoveredRoute[],
  targetApplication?: string,
): void {
  for (const el of arrayNode.elements) {
    if (!ts.isObjectLiteralExpression(el)) continue;
    let routePath: string | undefined;
    let isIndex = false;
    let childrenArray: ts.ArrayLiteralExpression | undefined;

    for (const prop of el.properties) {
      if (!ts.isPropertyAssignment(prop)) continue;
      const key = prop.name.getText().replace(/['"]/g, '');
      if (key === 'path' && ts.isStringLiteral(prop.initializer)) {
        routePath = prop.initializer.text;
      } else if (key === 'index' && prop.initializer.kind === ts.SyntaxKind.TrueKeyword) {
        isIndex = true;
      } else if (key === 'children' && ts.isArrayLiteralExpression(prop.initializer)) {
        childrenArray = prop.initializer;
      }
    }

    const effectivePath = routePath ? joinRoutePaths(parentPath, routePath) : parentPath || '/';
    if (routePath !== undefined || isIndex) {
      routes.push({
        routePath: effectivePath,
        filePath: relPath,
        type: 'page',
        routerType: 'react-router',
        hasDynamicSegments: effectivePath.includes(':'),
        isCatchAll: effectivePath.includes('*') || undefined,
        classification: 'confirmed-route',
        application: targetApplication,
      });
    }

    if (childrenArray) {
      extractReactRouterObjects(childrenArray, effectivePath, relPath, routes, targetApplication);
    }
  }
}
