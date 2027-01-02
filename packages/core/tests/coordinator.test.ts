import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as os from 'node:os';
import { UIForgeCoordinator, TaskStateMachine } from '../src/index.js';

describe('@uiforge/core', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'uiforge-core-test-'));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('manages task state machine transitions cleanly', () => {
    const sm = new TaskStateMachine('ANALYZE');
    expect(sm.getSnapshot().status).toBe('IDLE');

    sm.transitionTo('INITIALIZING', 10);
    expect(sm.getSnapshot().status).toBe('INITIALIZING');
    expect(sm.getSnapshot().progressPercentage).toBe(10);

    sm.transitionTo('EXECUTING', 50);
    expect(sm.getSnapshot().status).toBe('EXECUTING');

    sm.transitionTo('COMPLETED');
    expect(sm.getSnapshot().status).toBe('COMPLETED');
    expect(sm.getSnapshot().progressPercentage).toBe(100);
    expect(sm.getSnapshot().completedAt).toBeDefined();
  });

  it('executes analysis workflow through coordinator', async () => {
    // Setup test repository
    const pkg = {
      name: 'core-test-app',
      dependencies: { next: '15.0.0' },
    };
    fs.writeFileSync(path.join(tmpDir, 'package.json'), JSON.stringify(pkg));
    const appDir = path.join(tmpDir, 'app');
    fs.mkdirSync(appDir);
    fs.writeFileSync(path.join(appDir, 'page.tsx'), 'export default () => <div>Next App</div>;');

    const coordinator = new UIForgeCoordinator();
    const result = await coordinator.executeAnalysis({ rootPath: tmpDir });

    expect(result.task.status).toBe('COMPLETED');
    expect(result.analysis.detectedFramework).toBe('next');
    expect(result.analysis.detectedRouter).toBe('app-router');
    expect(result.analysis.routeCount).toBe(1);
  });

  it('executes greenfield and brownfield requirement intelligence workflows', async () => {
    const coordinator = new UIForgeCoordinator();

    // Greenfield
    const greenfield = await coordinator.executeRequirementIntelligence({
      input: 'Build me a modern website for my clothing business.',
    });
    expect(greenfield.task.status).toBe('COMPLETED');
    expect(greenfield.requirements.requirements.productIdentity.mode).toBe('GREENFIELD');
    expect(greenfield.requirements.requirements.productCategory.primary).toBe('ecommerce');
    expect(greenfield.specification).toContain('# UIForge Requirement Intelligence Specification');
    expect(greenfield.designBrief.colorPreferences.contrastTarget).toBe('WCAG_AA');

    // Brownfield
    fs.writeFileSync(
      path.join(tmpDir, 'package.json'),
      JSON.stringify({
        name: 'brownfield-next',
        dependencies: { next: '15.0.0', react: '19.0.0' },
      }),
    );
    fs.mkdirSync(path.join(tmpDir, 'app'), { recursive: true });
    fs.writeFileSync(
      path.join(tmpDir, 'app', 'page.tsx'),
      'export default () => <main>Home</main>;',
    );
    const brownfield = await coordinator.executeRequirementIntelligence({
      rootPath: tmpDir,
      input: 'Add a pricing page while preserving the existing layout.',
    });
    expect(brownfield.task.status).toBe('COMPLETED');
    expect(brownfield.requirements.requirements.productIdentity.mode).toBe('BROWNFIELD');
    expect(brownfield.requirements.requirements.brownfieldContext?.framework).toBe('next');
    expect(brownfield.requirements.requirements.visualPreferences.preserveExistingIdentity).toBe(
      true,
    );

    // Multi-turn clarification answer + decomposition through coordinator
    const turn1 = await coordinator.executeRequirementIntelligence({
      input: 'Build me a modern website for my clothing business.',
    });
    const clrCat = turn1.requirements.requirements.clarificationQuestions.find(
      (q) => q.affectedRequirements[0] === 'productCategory',
    )!;
    const clrPages = turn1.requirements.requirements.clarificationQuestions.find(
      (q) => q.affectedRequirements[0] === 'pages',
    )!;
    const turn2 = await coordinator.executeRequirementIntelligence({
      input: 'Clarification responses.',
      previousResult: turn1.requirements,
      clarificationAnswers: [
        {
          questionId: clrCat.id,
          answer: 'Catalog/showcase with inquiry CTA, no online checkout or payments.',
        },
        {
          questionId: clrPages.id,
          answer: 'Home, Lookbook, Contact',
          affectedPages: ['Home', 'Lookbook', 'Contact'],
        },
      ],
    });
    expect(turn2.task.status).toBe('COMPLETED');
    expect(turn2.requirements.requirements.decisions?.some((d) => d.status === 'CONFIRMED')).toBe(
      true,
    );
    expect(turn2.requirements.requirements.decomposition?.pages.map((p) => p.name)).toEqual([
      'Home',
      'Lookbook',
      'Contact',
    ]);
    expect(turn2.specification).toContain('## 17. Clarification Decisions & Missing Details');
    expect(turn2.specification).toContain('## 18. Requirement Decomposition & Traceability');

    // End-to-end Phase 07.4 & 07.5 Specification Workflow with immutable snapshot lineage
    const specRev1 = await coordinator.executeSpecificationWorkflow({
      input: 'Build me a modern website for my clothing business.',
    });
    expect(specRev1.task.status).toBe('COMPLETED');
    expect(specRev1.validation.valid).toBe(true);
    expect(specRev1.productSpecification.userPersonas.status).toBe('UNRESOLVED');
    expect(specRev1.productSpecificationMarkdown).toContain('## 1. ProductContext');
    expect(specRev1.productSpecificationMarkdown).toContain('## 12. OpenQuestions');

    const specQCat = specRev1.requirements.requirements.clarificationQuestions.find(
      (q) => q.affectedRequirements[0] === 'productCategory',
    )!;
    const specRev2 = await coordinator.executeSpecificationWorkflow({
      input: 'Clarification.',
      previousResult: specRev1.requirements,
      previousSnapshot: specRev1.snapshot,
      clarificationAnswers: [
        { questionId: specQCat.id, answer: 'Catalog/showcase only, no checkout.' },
      ],
    });
    expect(specRev2.snapshot.revision).toBe(2);
    expect(specRev2.snapshot.parentSnapshotHash).toBe(specRev1.snapshot.contentHash);
    expect(specRev2.validation.valid).toBe(true);

    // End-to-end Phase 06 -> 07 -> 08 -> 11.1 UX Architecture workflow through Core coordinator
    const uxGreenfield = await coordinator.executeUxArchitectureWorkflow({
      input:
        'Build a real-time fintech treasury dashboard for monitoring alerts and approving wire transfers.',
      backendCapabilities: {
        search: { supported: true, scopes: ['ENTITY'], exactMatch: true },
        filtering: { supported: true, serverSide: true, expensiveQuery: true },
        sorting: { supported: true, scope: 'GLOBAL_SERVER' },
        pagination: { supported: true, totalCountKnown: true },
        isIdempotentSubmit: false,
      },
      explicitFlags: { expertiseLevel: 'EXPERT', taskFrequency: 'CONTINUOUS' },
    });
    expect(uxGreenfield.task.status).toBe('COMPLETED');
    expect(uxGreenfield.uxArchitecture.engagementMode).toBe('GREENFIELD');
    expect(uxGreenfield.uxArchitecture.upstreamProvenance.ddrDecisionId).toBeTruthy();
    expect(Object.keys(uxGreenfield.uxArchitecture.targetCoverage)).toHaveLength(14);
    expect(uxGreenfield.uxArchitectureMarkdown).toContain('# UX Architecture Report');

    const uxBrownfield = await coordinator.executeUxArchitectureWorkflow({
      rootPath: tmpDir,
      input: 'Add a reporting table while preserving existing navigation routes.',
      explicitFlags: { preserveBrownfieldRoutes: ['/'] },
    });
    expect(uxBrownfield.task.status).toBe('COMPLETED');
    expect(uxBrownfield.uxArchitecture.engagementMode).toBe('BROWNFIELD');
    expect(uxBrownfield.uxArchitecture.upstreamProvenance.projectAnalysisStatus).toBe('SUCCESS');
    expect(uxBrownfield.uxArchitecture.contextSummary.preservedBrownfieldRoutes).toContain('/');

    // End-to-end Phase 06 -> 07 -> 08 -> 11.1 -> 11.2–11.5 pipeline orchestration
    // Tied/ambiguous upstream DDR MUST propagate as non-compensable blocker (never rubber-stamp!).
    const fullPipe = await coordinator.executeFullUxPipelineWorkflow({
      input:
        'Build a fintech treasury console for monitoring liquidity alerts and submitting wire transfer instructions.',
      declareConceptualOnly: true,
    });
    expect(fullPipe.task.status).toBe('COMPLETED');
    expect(fullPipe.intelligence.interactionReport.status).toBe('CONCEPTUAL_ONLY');
    expect(fullPipe.intelligence.accessibilityReport.wcagConformanceClaimed).toBe(false);
    expect(
      fullPipe.intelligence.verificationReport.manualReviewSummary.pending,
    ).toBeGreaterThanOrEqual(5);
    expect(
      fullPipe.intelligence.functionalUxScoreReport.runtimeFunctionalQualityScore,
    ).toBeUndefined();
    expect(
      fullPipe.intelligence.functionalUxScoreReport.nonCompensableBlockers.some(
        (b) => b.rootCauseKey === 'UXH:UXH-UPSTREAM-INTEGRITY',
      ),
    ).toBe(true);
    expect(fullPipe.intelligence.functionalUxScoreReport.releaseStatus).toBe('BLOCKED');
    expect(fullPipe.intelligence.markdownSummary).toContain('Phase 11.2–11.5');
  });
});
