import * as fs from 'node:fs';
import { createRequire } from 'node:module';
import * as os from 'node:os';
import * as path from 'node:path';
import type * as TS from 'typescript';
import type {
  ExtractedImportEvidence,
  ExtractedMetadataEvidence,
  ExtractedPropEvidence,
  VerificationDiagnostic,
} from '@uiforge/contracts';
import {
  EXTRACTOR_VERSION,
  countOriginBreakdown,
  extractMetadataWithoutTsCompiler,
  extractStyleSignalsFromCss,
  type AstParserPort,
} from '../management/extractor.js';
import type { SafeNormalizedFile } from '../management/source-security.js';
import { deepFreeze } from '../shared/security.js';
import type {
  BuildAdapterResult,
  CompilerBuildAdapterPort,
  StrictTypeCheckAdapterPort,
  TypeAdapterResult,
} from '../verification/adapters.js';

type TsModule = typeof TS;

function loadTypeScript(): TsModule | null {
  try {
    const req = createRequire(import.meta.url);
    return req('typescript') as TsModule;
  } catch {
    try {
      const req = createRequire(path.join(process.cwd(), 'package.json'));
      return req('typescript') as TsModule;
    } catch {
      return null;
    }
  }
}

const BYPASS_RE =
  /(?:@ts-ignore|@ts-nocheck|@ts-expect-error|\bas\s+any\b|:\s*any\b|<\s*any\s*>|\bas\s+unknown\s+as\b)/g;

const MINIMAL_GLOBAL_JSX_SHIM = `
declare namespace JSX {
  interface Element { readonly __brand: 'jsx'; }
  interface ElementAttributesProperty { props: {}; }
  interface ElementChildrenAttribute { children: {}; }
  interface IntrinsicAttributes { key?: string | number; }
  interface IntrinsicElements {
    [elemName: string]: Record<string, unknown> & {
      children?: unknown;
      className?: string;
      id?: string;
      role?: string;
      type?: string;
      name?: string;
      value?: string | number | readonly string[];
      defaultValue?: string | number | readonly string[];
      checked?: boolean;
      disabled?: boolean;
      required?: boolean;
      placeholder?: string;
      href?: string;
      htmlFor?: string;
      tabIndex?: number;
      dir?: 'ltr' | 'rtl' | 'auto';
      lang?: string;
      open?: boolean;
      scope?: string;
      viewBox?: string;
      fill?: string;
      stroke?: string;
      d?: string;
      x?: number | string;
      y?: number | string;
      width?: number | string;
      height?: number | string;
      rx?: number | string;
      onClick?: (event: unknown) => void;
      onChange?: (event: unknown) => void;
      onSubmit?: (event: unknown) => void;
      onKeyDown?: (event: unknown) => void;
      style?: Record<string, string | number | undefined>;
    };
  }
}
declare module '*.css' {}
declare module '*.svg' { const src: string; export default src; }
`;

const REACT_TYPES_DTS = `
export type ReactNode = string | number | boolean | null | undefined | JSX.Element | ReadonlyArray<ReactNode>;
export interface CSSProperties { [key: string]: string | number | undefined; }
export interface ButtonHTMLAttributes<T = unknown> { type?: 'button' | 'submit' | 'reset'; disabled?: boolean; className?: string; children?: ReactNode; onClick?: (e: T) => void; }
export interface ComponentProps<T> { _t?: T; children?: ReactNode; }
export type FC<P = Record<string, unknown>> = (props: P) => ReactNode;
export function useState<T>(init: T | (() => T)): [T, (next: T | ((prev: T) => T)) => void];
export function useRef<T>(init: T): { current: T };
export function useEffect(fn: () => void | (() => void), deps?: ReadonlyArray<unknown>): void;
export function useId(): string;
export function forwardRef<T, P = Record<string, unknown>>(render: (props: P, ref: { current: T | null }) => ReactNode): FC<P>;
export function memo<P = Record<string, unknown>>(comp: FC<P>): FC<P>;
export const Fragment: unique symbol;
`;

const REACT_JSX_RUNTIME_DTS = `
export function jsx(type: unknown, props: Record<string, unknown>, key?: string | number): JSX.Element;
export function jsxs(type: unknown, props: Record<string, unknown>, key?: string | number): JSX.Element;
export const Fragment: unique symbol;
`;

function findRealReactTypesRoot(): string | null {
  const candidates = [
    path.resolve(process.cwd(), 'packages', 'component-registry', 'node_modules', '@types'),
    path.resolve(process.cwd(), 'node_modules', '@types'),
  ];
  for (const c of candidates) {
    if (
      fs.existsSync(path.join(c, 'react', 'index.d.ts')) &&
      fs.existsSync(path.join(c, 'react-dom', 'index.d.ts'))
    ) {
      return c;
    }
  }
  return null;
}

function writeIsolatedReactShims(tmpDir: string): {
  globalPath: string;
  usedRealReactTypes: boolean;
  realTypesRoot?: string;
} {
  const realTypesRoot = findRealReactTypesRoot();
  const globalPath = path.join(tmpDir, '__uiforge_shims.d.ts');
  if (realTypesRoot) {
    // Use REAL @types/react + @types/react-dom (only declare CSS/SVG asset modules!)
    fs.writeFileSync(
      globalPath,
      `declare module '*.css' {}\ndeclare module '*.svg' { const src: string; export default src; }\n`,
      'utf8',
    );
    const destTypes = path.join(tmpDir, 'node_modules', '@types');
    fs.mkdirSync(destTypes, { recursive: true });
    for (const pkg of ['react', 'react-dom', 'csstype']) {
      const src = path.join(realTypesRoot, pkg);
      const dst = path.join(destTypes, pkg);
      if (fs.existsSync(src) && !fs.existsSync(dst)) {
        try {
          fs.symlinkSync(src, dst, 'junction');
        } catch {
          fs.cpSync(src, dst, { recursive: true });
        }
      }
    }
    return { globalPath, usedRealReactTypes: true, realTypesRoot };
  }
  fs.writeFileSync(globalPath, MINIMAL_GLOBAL_JSX_SHIM, 'utf8');
  const typesReact = path.join(tmpDir, 'node_modules', '@types', 'react');
  fs.mkdirSync(typesReact, { recursive: true });
  fs.writeFileSync(
    path.join(typesReact, 'package.json'),
    JSON.stringify({
      name: '@types/react',
      types: 'index.d.ts',
      exports: {
        '.': { types: './index.d.ts' },
        './jsx-runtime': { types: './jsx-runtime.d.ts' },
        './jsx-dev-runtime': { types: './jsx-runtime.d.ts' },
      },
    }),
    'utf8',
  );
  fs.writeFileSync(path.join(typesReact, 'index.d.ts'), REACT_TYPES_DTS, 'utf8');
  fs.writeFileSync(path.join(typesReact, 'jsx-runtime.d.ts'), REACT_JSX_RUNTIME_DTS, 'utf8');
  return { globalPath, usedRealReactTypes: false };
}

function collectPropsFromTypeNode(
  ts: TsModule,
  sf: TS.SourceFile,
  typeNode: TS.TypeNode | undefined,
  sourceFileRel: string,
  localTypes: ReadonlyMap<string, TS.InterfaceDeclaration | TS.TypeAliasDeclaration>,
  out: ExtractedPropEvidence[],
  seenNames: Set<string>,
  depth = 0,
): void {
  if (!typeNode || depth > 4) return;
  if (ts.isTypeLiteralNode(typeNode)) {
    for (const member of typeNode.members) {
      if (ts.isPropertySignature(member) && member.name) {
        const name = member.name.getText(sf).replace(/['"]/g, '');
        if (seenNames.has(name)) continue;
        seenNames.add(name);
        const typeText = member.type ? member.type.getText(sf).slice(0, 400) : 'unknown';
        const line = sf.getLineAndCharacterOfPosition(member.getStart(sf)).line + 1;
        out.push({
          name,
          typeText,
          required: !member.questionToken,
          isEventHandler: /^on[A-Z]/.test(name) || /=>/.test(typeText),
          isChildrenOrSlot: name === 'children' || /slot/i.test(name),
          isGeneric:
            /\b[A-Z]\b/.test(typeText) &&
            !/^(?:React|HTMLElement|HTMLButtonElement|CSSProperties|JSX)/.test(typeText),
          isUnionOrIntersection: typeText.includes('|') || typeText.includes('&'),
          origin: 'STATIC_EXTRACTED',
          sourceFile: sourceFileRel,
          line,
        });
      }
    }
    return;
  }
  if (ts.isIntersectionTypeNode(typeNode) || ts.isUnionTypeNode(typeNode)) {
    for (const t of typeNode.types) {
      collectPropsFromTypeNode(ts, sf, t, sourceFileRel, localTypes, out, seenNames, depth + 1);
    }
    return;
  }
  if (ts.isParenthesizedTypeNode(typeNode)) {
    collectPropsFromTypeNode(
      ts,
      sf,
      typeNode.type,
      sourceFileRel,
      localTypes,
      out,
      seenNames,
      depth + 1,
    );
    return;
  }
  if (ts.isTypeReferenceNode(typeNode)) {
    const refName = typeNode.typeName.getText(sf);
    const local = localTypes.get(refName);
    if (local) {
      if (ts.isInterfaceDeclaration(local)) {
        for (const hc of local.heritageClauses ?? []) {
          for (const ht of hc.types) {
            const baseName = ht.expression.getText(sf);
            const base = localTypes.get(baseName);
            if (base && ts.isInterfaceDeclaration(base)) {
              for (const bm of base.members) {
                if (ts.isPropertySignature(bm) && bm.name) {
                  const name = bm.name.getText(sf).replace(/['"]/g, '');
                  if (seenNames.has(name)) continue;
                  seenNames.add(name);
                  const typeText = bm.type ? bm.type.getText(sf).slice(0, 400) : 'unknown';
                  out.push({
                    name,
                    typeText,
                    required: !bm.questionToken,
                    isEventHandler: /^on[A-Z]/.test(name) || /=>/.test(typeText),
                    isChildrenOrSlot: name === 'children' || /slot/i.test(name),
                    isUnionOrIntersection: typeText.includes('|') || typeText.includes('&'),
                    origin: 'STATIC_EXTRACTED',
                    sourceFile: sourceFileRel,
                    line: sf.getLineAndCharacterOfPosition(bm.getStart(sf)).line + 1,
                  });
                }
              }
            }
          }
        }
        for (const member of local.members) {
          if (ts.isPropertySignature(member) && member.name) {
            const name = member.name.getText(sf).replace(/['"]/g, '');
            if (seenNames.has(name)) continue;
            seenNames.add(name);
            const typeText = member.type ? member.type.getText(sf).slice(0, 400) : 'unknown';
            out.push({
              name,
              typeText,
              required: !member.questionToken,
              isEventHandler: /^on[A-Z]/.test(name) || /=>/.test(typeText),
              isChildrenOrSlot: name === 'children' || /slot/i.test(name),
              isGeneric: Boolean(local.typeParameters?.length),
              isUnionOrIntersection: typeText.includes('|') || typeText.includes('&'),
              origin: 'STATIC_EXTRACTED',
              sourceFile: sourceFileRel,
              line: sf.getLineAndCharacterOfPosition(member.getStart(sf)).line + 1,
            });
          }
        }
      } else if (ts.isTypeAliasDeclaration(local)) {
        collectPropsFromTypeNode(
          ts,
          sf,
          local.type,
          sourceFileRel,
          localTypes,
          out,
          seenNames,
          depth + 1,
        );
      }
    } else if (refName && out.length === 0) {
      out.push({
        name: `__unresolvedPropsType_${refName}`,
        typeText: refName,
        required: false,
        isEventHandler: false,
        isChildrenOrSlot: false,
        origin: 'UNKNOWN',
        sourceFile: sourceFileRel,
        notes: `Imported or external props type '${refName}' could not be resolved statically.`,
      });
    }
  }
}

/**
 * Real TypeScript Compiler API AST extractor (zero eval, zero source execution).
 * Falls back honestly to partial/unsupported scanner for `.vue`/`.svelte`/non-TS formats.
 */
export function createTypeScriptAstAdapter(): AstParserPort {
  const ts = loadTypeScript();
  if (!ts) {
    return {
      parserId: 'regex-fallback-scanner (typescript unavailable)',
      extractFromFiles: extractMetadataWithoutTsCompiler,
    };
  }

  return {
    parserId: `typescript-ast@${ts.version}`,
    extractFromFiles({ entryFile, files, frameworkHint }): ExtractedMetadataEvidence {
      const lowerEntry = entryFile.toLowerCase();
      if (
        lowerEntry.endsWith('.vue') ||
        lowerEntry.endsWith('.svelte') ||
        /\.(?:py|rb|go|rs|java|php)$/i.test(lowerEntry)
      ) {
        return extractMetadataWithoutTsCompiler({ entryFile, files, frameworkHint });
      }

      const imports: ExtractedImportEvidence[] = [];
      const localEdges = new Set<string>();
      const namedExports = new Set<string>();
      const reExports = new Set<string>();
      const props: ExtractedPropEvidence[] = [];
      const seenProps = new Set<string>();
      const semanticElements = new Set<string>();
      const ariaAttributes = new Set<string>();
      const unsupportedPatterns: string[] = [];
      const defaultValues = new Map<string, string>();
      const localTypes = new Map<string, TS.InterfaceDeclaration | TS.TypeAliasDeclaration>();
      let defaultExport: string | undefined;
      let componentName: string | undefined;
      let directive: ExtractedMetadataEvidence['directive'] = 'none';
      let syntaxErrorCount = 0;

      const tsFiles = files.filter((f) =>
        /\.(?:ts|tsx|js|jsx|mts|mjs|cts|cjs)$/.test(f.relativePath.toLowerCase()),
      );
      const parsedSources: Array<{ file: SafeNormalizedFile; sf: TS.SourceFile }> = [];

      // Pass 1: parse ASTs and collect local interfaces/type aliases across bundle!
      for (const file of tsFiles) {
        const text = file.bytes.toString('utf8');
        const kind = file.relativePath.endsWith('.tsx')
          ? ts.ScriptKind.TSX
          : file.relativePath.endsWith('.jsx')
            ? ts.ScriptKind.JSX
            : file.relativePath.endsWith('.js') || file.relativePath.endsWith('.mjs')
              ? ts.ScriptKind.JS
              : ts.ScriptKind.TS;
        const sf = ts.createSourceFile(file.relativePath, text, ts.ScriptTarget.ESNext, true, kind);
        parsedSources.push({ file, sf });

        // Detect syntax diagnostics directly without emitting
        const diags = (sf as unknown as { parseDiagnostics?: ReadonlyArray<unknown> })
          .parseDiagnostics;
        if (diags && diags.length > 0) syntaxErrorCount += diags.length;

        for (const stmt of sf.statements) {
          if (ts.isInterfaceDeclaration(stmt) && stmt.name) {
            localTypes.set(stmt.name.text, stmt);
          } else if (ts.isTypeAliasDeclaration(stmt) && stmt.name) {
            localTypes.set(stmt.name.text, stmt);
          }
        }
      }

      // Pass 2: walk every file for imports, exports, re-exports, props, defaults, JSX, ARIA
      for (const { file, sf } of parsedSources) {
        const isEntry = file.relativePath === entryFile;
        if (isEntry) {
          const firstStmt = sf.statements[0];
          if (
            firstStmt &&
            ts.isExpressionStatement(firstStmt) &&
            ts.isStringLiteral(firstStmt.expression)
          ) {
            if (firstStmt.expression.text === 'use client') directive = 'use client';
            else if (firstStmt.expression.text === 'use server') directive = 'use server';
          }
        }

        const visit = (node: TS.Node): void => {
          // Static imports
          if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
            const spec = node.moduleSpecifier.text;
            const isTypeOnly = Boolean(node.importClause?.isTypeOnly);
            const names: string[] = [];
            if (node.importClause?.name) names.push(node.importClause.name.text);
            if (node.importClause?.namedBindings) {
              if (ts.isNamedImports(node.importClause.namedBindings)) {
                for (const el of node.importClause.namedBindings.elements) {
                  names.push(el.name.text);
                }
              } else if (ts.isNamespaceImport(node.importClause.namedBindings)) {
                names.push(`* as ${node.importClause.namedBindings.name.text}`);
              }
            }
            const kind: ExtractedImportEvidence['kind'] = isTypeOnly
              ? 'type-only'
              : spec.endsWith('.css') || spec.endsWith('.scss')
                ? 'css'
                : /\.(?:png|jpe?g|svg|webp|woff2?)$/i.test(spec)
                  ? 'asset'
                  : spec.startsWith('./') || spec.startsWith('../')
                    ? 'local'
                    : 'runtime';
            imports.push({
              specifier: spec,
              kind,
              importedNames: names,
              sourceFile: file.relativePath,
              line: sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1,
            });
            if (kind === 'local' && !spec.startsWith('..')) {
              localEdges.add(spec.replace(/^\.\//, ''));
            }
          }

          // Re-exports
          if (ts.isExportDeclaration(node)) {
            if (node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
              const spec = node.moduleSpecifier.text;
              reExports.add(spec);
              if (spec.startsWith('./') || spec.startsWith('../')) {
                const fromParts = file.relativePath.split('/');
                fromParts.pop();
                for (const part of spec.split('/')) {
                  if (part === '.' || part === '') continue;
                  if (part === '..') fromParts.pop();
                  else fromParts.push(part);
                }
                const base = fromParts.join('/');
                const exists = files.some((f) =>
                  [
                    base,
                    base.replace(/\.js$/, '.ts'),
                    base.replace(/\.js$/, '.tsx'),
                    `${base}.ts`,
                    `${base}.tsx`,
                    `${base}.js`,
                    `${base}.jsx`,
                    `${base}/index.ts`,
                    `${base}/index.tsx`,
                  ].includes(f.relativePath),
                );
                if (!exists) {
                  unsupportedPatterns.push(
                    `Unresolved local re-export '${spec}' in '${file.relativePath}'.`,
                  );
                }
              }
              if (node.exportClause && ts.isNamedExports(node.exportClause)) {
                for (const el of node.exportClause.elements) {
                  if (isEntry) namedExports.add(el.name.text);
                }
              } else if (isEntry) {
                reExports.add(`* from ${spec}`);
              }
            } else if (isEntry && node.exportClause && ts.isNamedExports(node.exportClause)) {
              for (const el of node.exportClause.elements) {
                namedExports.add(el.name.text);
              }
            }
          }

          // Dynamic imports
          if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
            const arg = node.arguments[0];
            if (arg && ts.isStringLiteral(arg)) {
              imports.push({
                specifier: arg.text,
                kind: 'dynamic',
                importedNames: [],
                sourceFile: file.relativePath,
                line: sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1,
                isDynamicNonLiteral: false,
              });
            } else {
              const exprText = arg ? arg.getText(sf).slice(0, 120) : 'dynamic()';
              imports.push({
                specifier: exprText,
                kind: 'dynamic',
                importedNames: [],
                sourceFile: file.relativePath,
                line: sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1,
                isDynamicNonLiteral: true,
              });
              unsupportedPatterns.push(
                `Non-literal dynamic import '${exprText}' in ${file.relativePath}.`,
              );
            }
          }

          // Default export assignment
          if (isEntry && ts.isExportAssignment(node)) {
            defaultExport = node.expression.getText(sf).slice(0, 100);
          }

          // Component functions & variable arrow components on entry
          if (isEntry && ts.isFunctionDeclaration(node)) {
            const mods = ts.canHaveModifiers(node) ? ts.getModifiers(node) : undefined;
            const isExported = mods?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
            const isDefault = mods?.some((m) => m.kind === ts.SyntaxKind.DefaultKeyword);
            const name = node.name?.text;
            if (isExported && name) namedExports.add(name);
            if (isDefault) defaultExport = name ?? 'default';
            if (isExported && name && /^[A-Z]/.test(name) && !componentName) componentName = name;

            const firstParam = node.parameters[0];
            if (isExported && firstParam) {
              if (ts.isObjectBindingPattern(firstParam.name)) {
                for (const el of firstParam.name.elements) {
                  if (el.initializer) {
                    defaultValues.set(
                      el.name.getText(sf),
                      el.initializer.getText(sf).slice(0, 120),
                    );
                  }
                }
              }
              collectPropsFromTypeNode(
                ts,
                sf,
                firstParam.type,
                file.relativePath,
                localTypes,
                props,
                seenProps,
              );
            }
          }

          if (isEntry && ts.isVariableStatement(node)) {
            const mods = ts.canHaveModifiers(node) ? ts.getModifiers(node) : undefined;
            const isExported = mods?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
            if (isExported) {
              for (const decl of node.declarationList.declarations) {
                const name = decl.name.getText(sf);
                namedExports.add(name);
                if (/^[A-Z]/.test(name) && !componentName) componentName = name;
                if (
                  decl.initializer &&
                  (ts.isArrowFunction(decl.initializer) ||
                    ts.isFunctionExpression(decl.initializer))
                ) {
                  const p0 = decl.initializer.parameters[0];
                  if (p0) {
                    if (ts.isObjectBindingPattern(p0.name)) {
                      for (const el of p0.name.elements) {
                        if (el.initializer) {
                          defaultValues.set(
                            el.name.getText(sf),
                            el.initializer.getText(sf).slice(0, 120),
                          );
                        }
                      }
                    }
                    collectPropsFromTypeNode(
                      ts,
                      sf,
                      p0.type,
                      file.relativePath,
                      localTypes,
                      props,
                      seenProps,
                    );
                  }
                } else if (decl.initializer && ts.isCallExpression(decl.initializer)) {
                  const exprText = decl.initializer.expression.getText(sf);
                  if (/\b(?:forwardRef|memo)$/.test(exprText)) {
                    const typeArg = exprText.endsWith('forwardRef')
                      ? decl.initializer.typeArguments?.[1]
                      : decl.initializer.typeArguments?.[0];
                    if (typeArg) {
                      collectPropsFromTypeNode(
                        ts,
                        sf,
                        typeArg,
                        file.relativePath,
                        localTypes,
                        props,
                        seenProps,
                      );
                    }
                  }
                }
              }
            }
          }

          // Exported interfaces / types on entry
          if (isEntry && (ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node))) {
            const mods = ts.canHaveModifiers(node) ? ts.getModifiers(node) : undefined;
            if (mods?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)) {
              namedExports.add(node.name.text);
            }
          }

          // JSX semantic elements & ARIA attributes
          if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
            const tag = node.tagName.getText(sf);
            if (/^[a-z]/.test(tag)) semanticElements.add(tag);
            for (const attr of node.attributes.properties) {
              if (ts.isJsxAttribute(attr)) {
                const attrName = attr.name.getText(sf);
                if (attrName.startsWith('aria-') || attrName === 'role') {
                  ariaAttributes.add(attrName);
                }
              }
            }
          }

          ts.forEachChild(node, visit);
        };

        visit(sf);
      }

      // Attach extracted default values cleanly onto matching props
      const enrichedProps: ExtractedPropEvidence[] = props.map((p) => {
        const def = defaultValues.get(p.name);
        return def !== undefined ? { ...p, defaultValue: def } : p;
      });

      // Fallback: if entry declares an interface ending in Props and component fn didn't annotate directly
      if (enrichedProps.length === 0) {
        for (const [tName, decl] of localTypes.entries()) {
          if (/Props$/.test(tName)) {
            const synth = ts.factory.createTypeReferenceNode(tName);
            collectPropsFromTypeNode(
              ts,
              parsedSources[0]!.sf,
              synth,
              entryFile,
              localTypes,
              enrichedProps,
              seenProps,
            );
            if (enrichedProps.length > 0 && !componentName) {
              componentName = tName.replace(/Props$/, '');
            }
          }
          void decl;
        }
      }

      const events = enrichedProps
        .filter((p) => p.isEventHandler)
        .map((p) => p.name)
        .sort();
      const slots = enrichedProps
        .filter((p) => p.isChildrenOrSlot)
        .map((p) => p.name)
        .sort();
      const propNames = new Set(enrichedProps.map((p) => p.name));
      const hasControlled =
        propNames.has('value') || propNames.has('open') || propNames.has('checked');
      const hasDefault =
        propNames.has('defaultValue') ||
        propNames.has('defaultOpen') ||
        propNames.has('defaultChecked');
      const controlMode: ExtractedMetadataEvidence['controlMode'] =
        hasControlled && hasDefault
          ? 'DUAL'
          : hasControlled
            ? 'CONTROLLED'
            : hasDefault
              ? 'UNCONTROLLED'
              : events.length > 0
                ? 'STATIC'
                : enrichedProps.length > 0
                  ? 'STATIC'
                  : 'UNKNOWN';

      // Extract union literal variant names if a `variant` prop exists
      const variantProp = enrichedProps.find((p) => p.name === 'variant');
      const variants = variantProp
        ? [...variantProp.typeText.matchAll(/['"]([a-zA-Z0-9_-]+)['"]/g)].map((m) => m[1]!)
        : [];

      const styleSignals = extractStyleSignalsFromCss(files);
      const status: ExtractedMetadataEvidence['status'] =
        syntaxErrorCount > 0
          ? 'FAILED'
          : enrichedProps.some((p) => p.origin === 'UNKNOWN') ||
              unsupportedPatterns.some((p) => p.startsWith('Unresolved local re-export'))
            ? 'PARTIAL_EXTRACTION'
            : 'COMPLETE_STATIC';

      return deepFreeze({
        extractionVersion: EXTRACTOR_VERSION,
        parserId: `typescript-ast@${ts.version}`,
        status,
        ...(componentName ? { componentName } : {}),
        framework: frameworkHint ?? 'react',
        directive,
        ...(defaultExport ? { defaultExport } : {}),
        namedExports: [...namedExports].sort(),
        reExports: [...reExports].sort(),
        imports,
        localFileEdges: [...localEdges].sort(),
        props: enrichedProps,
        events,
        slots,
        controlMode,
        variants,
        ...styleSignals,
        semanticElements: [...semanticElements].sort(),
        ariaAttributes: [...ariaAttributes].sort(),
        unsupportedPatterns: [
          ...unsupportedPatterns,
          ...(syntaxErrorCount > 0
            ? [`Detected ${syntaxErrorCount} syntax parse diagnostic(s).`]
            : []),
        ],
        contradictions: [],
        originBreakdown: countOriginBreakdown(
          enrichedProps,
          imports.length + namedExports.size + semanticElements.size + ariaAttributes.size,
          [],
        ),
        limitations: [
          'Static AST extraction only — zero component code executed.',
          'Presence of aria-* attributes, @media rules, or TypeScript annotations never proves runtime accessibility, responsive reflow, or passing compilation.',
        ],
      }) as ExtractedMetadataEvidence;
    },
  };
}

function formatTsDiagnostics(
  ts: TsModule,
  diagnostics: ReadonlyArray<TS.Diagnostic>,
  tmpDir: string,
): VerificationDiagnostic[] {
  return diagnostics.slice(0, 40).map((d) => {
    const file = d.file
      ? path.relative(tmpDir, d.file.fileName).split(path.sep).join('/')
      : undefined;
    const pos =
      d.file && d.start !== undefined ? d.file.getLineAndCharacterOfPosition(d.start) : undefined;
    return {
      code: `TS${d.code}`,
      severity:
        d.category === ts.DiagnosticCategory.Error
          ? 'ERROR'
          : d.category === ts.DiagnosticCategory.Warning
            ? 'WARNING'
            : 'INFO',
      message: ts.flattenDiagnosticMessageText(d.messageText, '\n').slice(0, 800),
      ...(file ? { file } : {}),
      ...(pos ? { line: pos.line + 1, column: pos.character + 1 } : {}),
    };
  });
}

function cleanupTempBundle(tmpDir: string): void {
  const destTypes = path.join(tmpDir, 'node_modules', '@types');
  if (fs.existsSync(destTypes)) {
    for (const entry of fs.readdirSync(destTypes)) {
      const p = path.join(destTypes, entry);
      try {
        if (fs.lstatSync(p).isSymbolicLink()) fs.unlinkSync(p);
      } catch {
        // ignore
      }
    }
  }
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
function materializeTempBundle(
  files: ReadonlyArray<SafeNormalizedFile>,
  extraFiles: ReadonlyArray<{ relativePath: string; content: string }> = [],
): string {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'uiforge-ph107-'));
  for (const f of files) {
    const dest = path.join(tmpDir, ...f.relativePath.split('/'));
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, f.bytes);
  }
  for (const extra of extraFiles) {
    const dest = path.join(tmpDir, ...extra.relativePath.split('/'));
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, extra.content, 'utf8');
  }
  return tmpDir;
}

/**
 * Real isolated TypeScript Build Adapter (PH10.7-01).
 * Compiles & emits the actual component entry + local imports into a disposable temp directory.
 * Never mutates the host monorepo or executes third-party lifecycle scripts.
 */
export function createTypeScriptBuildAdapter(): CompilerBuildAdapterPort {
  const ts = loadTypeScript();
  if (!ts) {
    return {
      executionMode: 'HOST_CONTROLLED',
      runBuild: () => ({
        executed: false,
        toolIdentity: 'typescript-unavailable',
        entryParticipated: false,
        commandSummary: 'typescript module not resolvable',
        exitCode: 1,
        durationMs: 0,
        emittedFiles: [],
        diagnostics: [],
        blockedReason: 'TypeScript compiler module is unavailable.',
      }),
    };
  }

  return {
    executionMode: 'HOST_CONTROLLED',
    runBuild({ entryFile, files }): BuildAdapterResult {
      const start = performance.now();
      const outSubdir = '__uiforge_out';
      const tmpDir = materializeTempBundle(files);
      try {
        const shimInfo = writeIsolatedReactShims(tmpDir);
        const globalShimPath = shimInfo.globalPath;
        const tsEntryPaths = files
          .filter((f) => /\.(?:ts|tsx|js|jsx|mts|cts)$/.test(f.relativePath.toLowerCase()))
          .map((f) => path.join(tmpDir, ...f.relativePath.split('/')));
        const entryAbs = path.join(tmpDir, ...entryFile.split('/'));
        const outDir = path.join(tmpDir, outSubdir);
        fs.mkdirSync(outDir, { recursive: true });

        const options: TS.CompilerOptions = {
          target: ts.ScriptTarget.ES2022,
          module: ts.ModuleKind.ESNext,
          moduleResolution: ts.ModuleResolutionKind.Bundler,
          jsx: ts.JsxEmit.ReactJSX,
          jsxImportSource: 'react',
          strict: true,
          noImplicitAny: true,
          noUncheckedIndexedAccess: true,
          allowJs: true,
          skipLibCheck: true,
          esModuleInterop: true,
          isolatedModules: true,
          noEmitOnError: true,
          outDir,
          rootDir: tmpDir,
        };

        const program = ts.createProgram([globalShimPath, ...tsEntryPaths], options);
        const entryParticipated = program
          .getSourceFiles()
          .some((sf) => path.resolve(sf.fileName) === path.resolve(entryAbs));
        const emitResult = program.emit();
        const allDiags = ts.getPreEmitDiagnostics(program).concat(emitResult.diagnostics);
        const formatted = formatTsDiagnostics(ts, allDiags, tmpDir);
        const errorCount = formatted.filter((d) => d.severity === 'ERROR').length;

        const emittedFiles: string[] = [];
        const walkOut = (dir: string): void => {
          for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
            const p = path.join(dir, e.name);
            if (e.isDirectory()) walkOut(p);
            else emittedFiles.push(path.relative(outDir, p).split(path.sep).join('/'));
          }
        };
        if (fs.existsSync(outDir)) walkOut(outDir);

        return {
          executed: true,
          toolIdentity: shimInfo.usedRealReactTypes
            ? 'typescript-compiler-api+real-@types/react'
            : 'typescript-compiler-api (minimal-shim)',
          toolVersion: ts.version,
          entryParticipated,
          commandSummary: `ts.createProgram([${entryFile} + ${Math.max(0, tsEntryPaths.length - 1)} local file(s)]) -> emit()`,
          exitCode: errorCount === 0 && !emitResult.emitSkipped && entryParticipated ? 0 : 1,
          durationMs: Math.round((performance.now() - start) * 100) / 100,
          emittedFiles: emittedFiles.sort(),
          diagnostics: formatted,
        };
      } finally {
        cleanupTempBundle(tmpDir);
      }
    },
  };
}

/**
 * Real strict TypeScript Type Verification Adapter (PH10.7-02).
 * Enforces strict mode, detects `@ts-ignore`/`@ts-nocheck`/`any` bypasses, and runs
 * positive & negative consumer usage fixtures.
 */
export function createTypeScriptStrictTypeAdapter(): StrictTypeCheckAdapterPort {
  const ts = loadTypeScript();
  if (!ts) {
    return {
      executionMode: 'HOST_CONTROLLED',
      runTypeCheck: () => ({
        executed: false,
        toolIdentity: 'typescript-unavailable',
        entryParticipated: false,
        commandSummary: 'typescript module not resolvable',
        exitCode: 1,
        durationMs: 0,
        bypassFlagsFound: [],
        positiveFixturePassed: false,
        negativeFixtureCaughtError: false,
        diagnostics: [],
        blockedReason: 'TypeScript compiler module is unavailable.',
      }),
    };
  }

  return {
    executionMode: 'HOST_CONTROLLED',
    runTypeCheck({
      entryFile,
      files,
      positiveUsageFixture,
      negativeUsageFixture,
    }): TypeAdapterResult {
      const start = performance.now();
      const bypassFlagsFound: string[] = [];
      for (const f of files) {
        if (!/\.(?:ts|tsx|mts|cts)$/.test(f.relativePath.toLowerCase())) continue;
        const text = f.bytes.toString('utf8');
        const matches = text.match(BYPASS_RE);
        if (matches) {
          for (const m of matches) {
            bypassFlagsFound.push(`${f.relativePath}:${m.trim()}`);
          }
        }
      }

      const posRel = '__uiforge_positive_usage.tsx';
      const negRel = '__uiforge_negative_usage.tsx';
      const extra: Array<{ relativePath: string; content: string }> = [];
      if (positiveUsageFixture) extra.push({ relativePath: posRel, content: positiveUsageFixture });

      const tmpDir = materializeTempBundle(files, extra);
      try {
        const shimInfo = writeIsolatedReactShims(tmpDir);
        const globalShimPath = shimInfo.globalPath;
        const tsPaths = files
          .filter((f) => /\.(?:ts|tsx|mts|cts)$/.test(f.relativePath.toLowerCase()))
          .map((f) => path.join(tmpDir, ...f.relativePath.split('/')));
        const entryAbs = path.join(tmpDir, ...entryFile.split('/'));

        const options: TS.CompilerOptions = {
          target: ts.ScriptTarget.ES2022,
          module: ts.ModuleKind.ESNext,
          moduleResolution: ts.ModuleResolutionKind.Bundler,
          jsx: ts.JsxEmit.ReactJSX,
          jsxImportSource: 'react',
          strict: true,
          noImplicitAny: true,
          strictNullChecks: true,
          noUncheckedIndexedAccess: true,
          noEmit: true,
          skipLibCheck: true,
          esModuleInterop: true,
        };

        const mainRoots = [
          globalShimPath,
          ...tsPaths,
          ...(positiveUsageFixture ? [path.join(tmpDir, posRel)] : []),
        ];
        const prog = ts.createProgram(mainRoots, options);
        const entryParticipated = prog
          .getSourceFiles()
          .some((sf) => path.resolve(sf.fileName) === path.resolve(entryAbs));
        const diags = ts.getPreEmitDiagnostics(prog);
        const formatted = formatTsDiagnostics(ts, diags, tmpDir);
        const errorCount = formatted.filter((d) => d.severity === 'ERROR').length;
        const posPassed = positiveUsageFixture
          ? !diags.some(
              (d) =>
                d.file && path.resolve(d.file.fileName) === path.resolve(path.join(tmpDir, posRel)),
            )
          : true;

        let negativeFixtureCaughtError = false;
        if (negativeUsageFixture) {
          const negAbs = path.join(tmpDir, negRel);
          fs.writeFileSync(negAbs, negativeUsageFixture, 'utf8');
          const negProg = ts.createProgram([...mainRoots, negAbs], options);
          const negDiags = ts.getPreEmitDiagnostics(negProg);
          // Require a genuine semantic TYPE error (not syntax TS1xxx or missing module TS2307!)
          negativeFixtureCaughtError = negDiags.some(
            (d) =>
              d.file &&
              path.resolve(d.file.fileName) === path.resolve(negAbs) &&
              d.category === ts.DiagnosticCategory.Error &&
              (d.code < 1000 || d.code >= 2000) &&
              d.code !== 2307,
          );
        }

        return {
          executed: true,
          toolIdentity: shimInfo.usedRealReactTypes
            ? 'typescript-strict-checker+real-@types/react'
            : 'typescript-strict-checker (minimal-shim)',
          toolVersion: ts.version,
          entryParticipated,
          commandSummary: `tsc --strict --noImplicitAny --noUncheckedIndexedAccess --noEmit (${entryFile})`,
          exitCode: errorCount === 0 && entryParticipated ? 0 : 1,
          durationMs: Math.round((performance.now() - start) * 100) / 100,
          bypassFlagsFound,
          positiveFixturePassed: posPassed,
          negativeFixtureCaughtError,
          diagnostics: formatted,
        };
      } finally {
        cleanupTempBundle(tmpDir);
      }
    },
  };
}
