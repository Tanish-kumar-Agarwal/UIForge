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
  });
});
