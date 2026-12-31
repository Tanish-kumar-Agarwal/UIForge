import * as fs from 'node:fs';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ComponentMetadataProfileSchema,
  MetadataCoverageReportSchema,
  type ComponentDescriptor,
  type DiscoveredComponent,
} from '@uiforge/contracts';
import {
  C38_SEED_TOKEN_PATHS,
  PHASE02_EXTERNAL_REFERENCES,
  getCanonicalComponentRegistry,
  mapDiscoveredProjectComponent,
  validateComponentDescriptor,
} from '../src/index.js';

const REPO_ROOT = path.resolve(import.meta.dirname, '../../..');

function cloneEnrichedButton(): ComponentDescriptor {
  const btn = getCanonicalComponentRegistry().getById('CMP-INT-BUTTON');
  if (!btn?.metadata) throw new Error('Expected enriched CMP-INT-BUTTON');
  return structuredClone(btn);
}

describe('Phase 10.2 — Intelligent Component Metadata (17 Dimensions)', () => {
  it('populates all 17 metadata dimensions coherently on all 113 descriptors with honest unknown/unavailable coverage', () => {
    const reg = getCanonicalComponentRegistry();
    const all = reg.listAll();
    expect(all).toHaveLength(113);

    const cov = reg.getMetadataCoverageReport();
    expect(MetadataCoverageReportSchema.parse(cov)).toEqual(cov);
    expect(cov.totalComponents).toBe(113);
    expect(cov.fullyStructurallyCompleteCount).toBe(113);
    for (const count of Object.values(cov.structuralDimensionCoverage)) {
      expect(count).toBe(113);
    }

    // Factual honesty: descriptors never fabricate local screenshots, executable examples, pinned external versions, or runtime a11y
    expect(cov.actualScreenshotCount).toBe(0);
    expect(cov.unavailableScreenshotCount).toBe(113);
    expect(cov.executableExampleCount).toBe(0);
    expect(cov.propsVerifiedExecutableCount).toBe(0);
    expect(cov.propsProposedCount).toBeGreaterThanOrEqual(300);
    expect(cov.verifiedImplementationFrameworkCount).toBe(0);
    expect(cov.runtimeA11yVerifiedCount).toBe(0);
    expect(cov.externalRefsUnverifiedVersionCount).toBe(cov.externalRefsVerifiedCount);

    for (const d of all) {
      expect(d.metadata).toBeDefined();
      expect(ComponentMetadataProfileSchema.safeParse(d.metadata).success).toBe(true);
      expect(d.metadata!.identity.stable).toBe(true);
      expect(d.metadata!.sourceRecord.executableCodeShipped).toBe(false);
      expect(d.metadata!.visualPreview.status).toBe('UNAVAILABLE');
      expect(d.metadata!.accessibilityStatus.runtimeVerified).toBe(false);
      expect(d.metadata!.licensing.scorecardPrecedence).toBe('PHASE_02_5_FINAL');
    }
  });

  it('reconciles Phase 02.5 final scorecard precedence including RESTRICTED OS-DASH-05 and unpinned package versions', () => {
    const scorecardRaw = JSON.parse(
      fs.readFileSync(
        path.join(
          REPO_ROOT,
          'research/phase-02/phase-02.5-selection-and-prioritization/data/candidate-selection-scorecard.json',
        ),
        'utf8',
      ),
    ) as
      | Array<{ candidateId: string; name: string; selectionEligibility: string }>
      | { candidates?: Array<{ candidateId: string; name: string; selectionEligibility: string }> };
    const scList = Array.isArray(scorecardRaw) ? scorecardRaw : (scorecardRaw.candidates ?? []);
    const byCid = new Map(scList.map((c) => [c.candidateId, c]));

    for (const ref of PHASE02_EXTERNAL_REFERENCES) {
      const sc = byCid.get(ref.candidateId);
      expect(sc, `Missing ${ref.candidateId} in Phase 02.5 scorecard`).toBeDefined();
      expect(ref.name.toLowerCase()).toBe(sc!.name.toLowerCase());
      expect(ref.scorecardEligibility).toBe(sc!.selectionEligibility);
      expect(ref.sourceVersionStatus).toBe('UNVERIFIED_LATEST');
      expect(ref.verifiedVersion).toBeUndefined();
      expect(ref.installedInWorkspace).toBe(false);
    }

    const monitoring = getCanonicalComponentRegistry().getById('CMP-DASH-MONITORING')!;
    expect(monitoring.metadata!.licensing.classification).toBe('RESTRICTED_OPTIONAL');
    expect(monitoring.metadata!.licensing.phase025Restrictions.join(' ')).toContain('OS-DASH-05');
  });

  it('enforces honest C38 seed-role disclosure and Phase 09 metadata separation', () => {
    const reg = getCanonicalComponentRegistry();
    for (const d of reg.listAll()) {
      const actualSeeds = new Set<string>();
      for (const [k, vals] of Object.entries(d.tokenDependencies)) {
        if (k === 'noHardcodedValues') continue;
        for (const role of vals as string[]) {
          if (C38_SEED_TOKEN_PATHS.has(role)) actualSeeds.add(role);
        }
      }
      expect(d.metadata!.stylingRequirements.baseArchitectureSeedRoles).toEqual(
        [...actualSeeds].sort((a, b) => a.localeCompare(b)),
      );
      expect(d.metadata!.stylingRequirements.tailwindRequired).toBe(false);
    }
  });

  it('meaningfully differentiates structurally distinct components across props, variants, responsive, a11y, and complexity', () => {
    const reg = getCanonicalComponentRegistry();
    const badge = reg.getById('CMP-DATA-BADGE')!;
    const grid = reg.getById('CMP-TBL-DENSE-OPERATIONAL')!;
    const basicTbl = reg.getById('CMP-TBL-BASIC-DATA')!;
    const tooltip = reg.getById('CMP-OVRL-TOOLTIP')!;
    const modal = reg.getById('CMP-MODL-DIALOG')!;
    const testList = reg.getById('CMP-TEST-LIST')!;
    const carousel = reg.getById('CMP-INT-CAROUSEL')!;
    const line = reg.getById('CMP-CHRT-LINE-SERIES')!;
    const bar = reg.getById('CMP-CHRT-BAR-COMPARISON')!;
    const btn = reg.getById('CMP-INT-BUTTON')!;
    const sw = reg.getById('CMP-INT-SWITCH')!;
    const edHero = reg.getById('CMP-HERO-EDITORIAL')!;
    const convHero = reg.getById('CMP-HERO-CONVERSION')!;

    expect(badge.metadata!.complexity.dimensions.structural).toBe('LOW');
    expect(grid.metadata!.complexity.dimensions.structural).toBe('VERY_HIGH');
    expect(grid.metadata!.responsive.reflowStrategy).toBe('LOCALIZED_SCROLL_2D');
    expect(basicTbl.metadata!.frameworkCompatibility.serverClientSuitability).toBe('SERVER_SAFE');
    expect(grid.metadata!.frameworkCompatibility.serverClientSuitability).toBe(
      'CLIENT_INTERACTIVE',
    );
    expect(tooltip.metadata!.accessibilityStatus.capabilities).not.toContain('modal-focus-trap');
    expect(modal.metadata!.accessibilityStatus.capabilities).toContain('modal-focus-trap');
    expect(testList.metadata!.complexity.overallLevel).toBe('LOW');
    expect(carousel.metadata!.complexity.overallLevel).toBe('VERY_HIGH');
    expect(line.metadata!.naming.machineName).not.toBe(bar.metadata!.naming.machineName);
    expect(btn.metadata!.props.some((p) => p.name === 'type')).toBe(true);
    expect(sw.metadata!.props.some((p) => p.name === 'checked')).toBe(true);
    expect(edHero.metadata!.stylingRequirements.visualCharacteristics).toContain('editorial');
    expect(convHero.metadata!.stylingRequirements.visualCharacteristics).toContain('high-contrast');

    // No duplicate usage example titles/useCases across materially different descriptors
    const uniqueUseCases = new Set(
      reg.listAll().map((d) => d.metadata!.usageExamples[0]!.useCase.toLowerCase()),
    );
    expect(uniqueUseCases.size).toBe(113);
  });

  it('attaches honest UNVERIFIED/UNKNOWN Phase 10.2 metadata to Phase 06 AST-discovered components', () => {
    const discovered: DiscoveredComponent = {
      name: 'BillingTable',
      filePath: 'src/components/BillingTable.tsx',
      exportType: 'named',
      renderedComponents: ['table'],
      importedModules: ['react'],
      hasInlineStyles: false,
      usesCssClasses: true,
    };
    const mapped = mapDiscoveredProjectComponent(discovered, {
      id: 'CMP-TBL-BILLING-TABLE',
      primaryCategory: 'tables',
      description: 'Existing billing table discovered via Phase 06 AST scanner.',
      semanticPurpose: 'Preserves legacy invoice table until refactor approved.',
      problemAddressed: 'Tracks unverified brownfield component safely.',
    });
    expect(mapped.metadata?.identity.namespace).toBe('project-discovered');
    expect(mapped.metadata?.sourceVersion.versionStatus).toBe('UNKNOWN');
    expect(mapped.metadata?.licensing.verificationStatus).toBe('UNVERIFIED');
    expect(mapped.metadata?.accessibilityStatus.status).toBe('UNVERIFIED');
    expect(mapped.metadata?.responsive.verificationStatus).toBe('UNVERIFIED');
    expect(mapped.metadata?.visualPreview.status).toBe('UNAVAILABLE');
    // Real C38-C42 fallback paths (fixed Phase 10.1 drift)
    expect(mapped.tokenDependencies.typography).toEqual(['semantic.typography.body.size']);
    expect(mapped.tokenDependencies.responsive).toEqual(['semantic.layout.gutter']);
  });

  it('rejects fabricated metadata claims, XSS usage examples, unsafe screenshot paths, invalid props, and seed omissions', () => {
    const base = cloneEnrichedButton();

    // 1. False executableCodeShipped
    expect(
      validateComponentDescriptor({
        ...base,
        metadata: {
          ...base.metadata!,
          sourceRecord: { ...base.metadata!.sourceRecord, executableCodeShipped: true },
        },
      }).valid,
    ).toBe(false);

    // 2. Fabricated VERIFIED_PINNED source version ("latest-stable")
    expect(
      validateComponentDescriptor({
        ...base,
        metadata: {
          ...base.metadata!,
          sourceVersion: {
            ...base.metadata!.sourceVersion,
            versionStatus: 'VERIFIED_PINNED',
            componentSourceVersion: 'latest-stable',
          },
        },
      }).valid,
    ).toBe(false);

    // 3. Fabricated external version
    expect(
      validateComponentDescriptor({
        ...base,
        metadata: {
          ...base.metadata!,
          sourceVersion: {
            ...base.metadata!.sourceVersion,
            externalSourceVersions: [
              {
                candidateId: 'OS-COMP-02',
                versionStatus: 'VERIFIED_PINNED',
                recordedVersion: '^1.0.0',
                note: 'Bad range',
              },
            ],
          },
        },
      }).valid,
    ).toBe(false);

    // 4. False VERIFIED_IMPLEMENTATION framework claim on descriptor-only
    expect(
      validateComponentDescriptor({
        ...base,
        metadata: {
          ...base.metadata!,
          frameworkCompatibility: {
            ...base.metadata!.frameworkCompatibility,
            frameworks: [
              {
                framework: 'react',
                compatibilityClass: 'VERIFIED_IMPLEMENTATION',
                notes: 'Spoofed',
              },
            ],
          },
        },
      }).valid,
    ).toBe(false);

    // 5. False IMMEDIATELY_COMPATIBLE with uninstalled required dependency
    expect(
      validateComponentDescriptor({
        ...base,
        metadata: {
          ...base.metadata!,
          dependencyProfile: {
            ...base.metadata!.dependencyProfile,
            requiredDependencies: [
              {
                packageName: '@tanstack/react-table',
                localAvailability: 'NOT_INSTALLED',
                approvalRequired: true,
                reason: 'Test required dep',
              },
            ],
            adoptionReadiness: 'IMMEDIATELY_COMPATIBLE',
          },
        },
      }).valid,
    ).toBe(false);

    // 6. Missing C38 seed disclosure
    expect(
      validateComponentDescriptor({
        ...base,
        metadata: {
          ...base.metadata!,
          stylingRequirements: {
            ...base.metadata!.stylingRequirements,
            baseArchitectureSeedRoles: [],
          },
        },
      }).valid,
    ).toBe(false);

    // 7. Duplicate prop name & invalid defaultValue
    expect(
      validateComponentDescriptor({
        ...base,
        metadata: {
          ...base.metadata!,
          props: [base.metadata!.props[0]!, base.metadata!.props[0]!],
        },
      }).valid,
    ).toBe(false);
    expect(
      validateComponentDescriptor({
        ...base,
        metadata: {
          ...base.metadata!,
          props: [
            {
              ...base.metadata!.props[1]!,
              defaultValue: 'not-in-enum',
            },
          ],
        },
      }).valid,
    ).toBe(false);

    // 8. False runtimeVerified accessibility
    expect(
      validateComponentDescriptor({
        ...base,
        metadata: {
          ...base.metadata!,
          accessibilityStatus: {
            ...base.metadata!.accessibilityStatus,
            runtimeVerified: true,
            status: 'VERIFIED_WITHIN_SCOPE',
          },
        },
      }).valid,
    ).toBe(false);

    // 9. Unsafe screenshot path & mediaType mismatch & incomplete VERIFIED_LOCAL
    expect(
      validateComponentDescriptor({
        ...base,
        metadata: {
          ...base.metadata!,
          visualPreview: {
            status: 'ILLUSTRATIVE_PREVIEW',
            assetRef: '../../secret.png',
            mediaType: 'image/png',
            authorizationStatus: 'OWNED',
            verificationStatus: 'UNVERIFIED',
          },
        },
      }).valid,
    ).toBe(false);
    expect(
      validateComponentDescriptor({
        ...base,
        metadata: {
          ...base.metadata!,
          visualPreview: {
            status: 'ILLUSTRATIVE_PREVIEW',
            assetRef: 'previews/button.jpg',
            mediaType: 'image/png',
            authorizationStatus: 'OWNED',
            verificationStatus: 'UNVERIFIED',
          },
        },
      }).valid,
    ).toBe(false);
    expect(
      validateComponentDescriptor({
        ...base,
        metadata: {
          ...base.metadata!,
          visualPreview: {
            status: 'VERIFIED_LOCAL',
            assetRef: 'previews/button.png',
            mediaType: 'image/png',
            authorizationStatus: 'OWNED',
            verificationStatus: 'VERIFIED',
          },
        },
      }).valid,
    ).toBe(false);

    // 10. Unsafe XSS snippet in usage example & false VERIFIED_EXECUTABLE
    expect(
      validateComponentDescriptor({
        ...base,
        metadata: {
          ...base.metadata!,
          usageExamples: [
            {
              ...base.metadata!.usageExamples[0]!,
              snippet: '<script>alert(1)</script>',
            },
          ],
        },
      }).valid,
    ).toBe(false);
    expect(
      validateComponentDescriptor({
        ...base,
        metadata: {
          ...base.metadata!,
          usageExamples: [
            {
              ...base.metadata!.usageExamples[0]!,
              classification: 'VERIFIED_EXECUTABLE',
            },
          ],
        },
      }).valid,
    ).toBe(false);

    // 11. Duplicate compatibility constraint ID
    expect(
      validateComponentDescriptor({
        ...base,
        metadata: {
          ...base.metadata!,
          compatibilityConstraints: [
            base.metadata!.compatibilityConstraints[0]!,
            base.metadata!.compatibilityConstraints[0]!,
          ],
        },
      }).valid,
    ).toBe(false);

    // 12. Blocked Phase 02.5 candidate smuggled via dependencyProfile (both candidateId AND packageName-only)
    expect(
      validateComponentDescriptor({
        ...base,
        metadata: {
          ...base.metadata!,
          dependencyProfile: {
            ...base.metadata!.dependencyProfile,
            optionalDependencies: [
              {
                packageName: 'backstopjs',
                candidateId: 'OS-VREG-05',
                localAvailability: 'NOT_INSTALLED',
                approvalRequired: true,
                reason: 'Blocked smuggling test',
              },
            ],
          },
        },
      }).valid,
    ).toBe(false);
    expect(
      validateComponentDescriptor({
        ...base,
        metadata: {
          ...base.metadata!,
          dependencyProfile: {
            ...base.metadata!.dependencyProfile,
            optionalDependencies: [
              {
                packageName: 'tabler-react',
                localAvailability: 'NOT_INSTALLED',
                approvalRequired: true,
                reason: 'Blocked package-name-only smuggling test',
              },
            ],
          },
        },
      }).valid,
    ).toBe(false);

    // 13. Zero event callback props across canonical registry carry controlMode='STATIC'; guard rejects regressions
    for (const d of getCanonicalComponentRegistry().listAll()) {
      for (const prop of d.metadata!.props) {
        if (/^on[A-Z]/.test(prop.name) && prop.type.includes('=>')) {
          expect(prop.controlMode, `${d.id}.${prop.name} must not be STATIC`).not.toBe('STATIC');
        }
      }
    }
    expect(
      validateComponentDescriptor({
        ...base,
        metadata: {
          ...base.metadata!,
          props: [
            {
              name: 'onAction',
              type: '() => void',
              required: false,
              description: 'Synthetic invalid STATIC callback regression test.',
              controlMode: 'STATIC',
              validationConstraints: [],
              verificationStatus: 'PROPOSED_FRAMEWORK_NEUTRAL',
            },
          ],
        },
      }).valid,
    ).toBe(false);

    // 14. Historical Phase 02.5 rationale versions preserved honestly as UNVERIFIED_LATEST notes
    const monitoring = getCanonicalComponentRegistry().getById('CMP-DASH-MONITORING')!;
    const rglVer = monitoring.metadata!.sourceVersion.externalSourceVersions.find(
      (v) => v.candidateId === 'OS-DASH-05',
    );
    expect(rglVer?.versionStatus).toBe('UNVERIFIED_LATEST');
    expect(rglVer?.note).toContain('v2.3.0');
  });
});
