import { describe, expect, it } from 'vitest';
import {
  isLocalPlaywrightAvailable,
  runUxBrowserVerification,
  type UxScenarioKind,
} from '../src/index.js';

const HASH = 'e'.repeat(64);
const REQUIRE_BROWSER = process.env['UIFORGE_REQUIRE_BROWSER'] === '1';

const ALL_12_SCENARIOS: ReadonlyArray<UxScenarioKind> = [
  'FINANCIAL_DASHBOARD',
  'TREASURY_TRANSFER',
  'ECOMMERCE_CHECKOUT',
  'HEALTHCARE_PORTAL',
  'ADMIN_CONSOLE',
  'CONSUMER_MOBILE',
  'DEV_DOCS',
  'RTL_APP',
  'REDUCED_MOTION',
  'BROWNFIELD_APP',
  'THEME_LIGHT_DARK',
  'AUTH_WORKFLOW',
];

describe('Phase 11.4 — Real React 19 + Chromium + axe-core UX Scenarios & Negative Regressions', () => {
  it('blocks untrusted source execution on host Playwright (fail-closed Phase 10 boundary)', async () => {
    const blocked = await runUxBrowserVerification({
      scenarioId: 'SCN-UNTRUSTED',
      kind: 'FINANCIAL_DASHBOARD',
      sourceContentHash: HASH,
      trustTier: 'UNTRUSTED_ISOLATED_REQUIRED',
      sandboxVerified: false,
    });
    expect(blocked.status).toBe('BLOCKED');
    expect(blocked.sandboxExecuted).toBe(false);
    expect(blocked.pageErrors.join(' ')).toMatch(/sandbox required/i);
  });

  it('executes all 12 real React 19 scenario apps in Chromium with @axe-core/playwright@4.14.1', async () => {
    const avail = isLocalPlaywrightAvailable();
    if (!avail) {
      if (REQUIRE_BROWSER) throw new Error('UIFORGE_REQUIRE_BROWSER=1 but Chromium unavailable');
      console.info('[UX-BROWSER-12] SKIPPED (browser unavailable)');
      return;
    }

    let passed = 0;
    for (const kind of ALL_12_SCENARIOS) {
      const res = await runUxBrowserVerification({
        scenarioId: `SCN-${kind}`,
        journeyId: `JRN-${kind}`,
        kind,
        sourceContentHash: HASH,
        theme: kind === 'THEME_LIGHT_DARK' ? 'dark' : 'light',
        direction: kind === 'RTL_APP' ? 'rtl' : 'ltr',
        reducedMotion: kind === 'REDUCED_MOTION',
      });
      expect(
        res.status,
        `${kind}: ${JSON.stringify({ obs: res.actionObservations, axe: res.axeScans, focus: res.focusChecks, geom: res.geometryChecks, errs: res.pageErrors })}`,
      ).toBe('PASSED');
      expect(res.axeScans.length).toBeGreaterThanOrEqual(1);
      expect(
        res.axeScans.every(
          (s) => s.status === 'EXECUTED' && s.violations === 0 && s.auditedNodeCount > 0,
        ),
      ).toBe(true);
      expect(res.actionObservations[0]?.expectedStateChanged).toBe(true);
      passed++;
    }
    console.info(
      `[UX-BROWSER-12] ${JSON.stringify({ discovered: 12, executed: 12, passed, skipped: 0 })}`,
    );
    expect(passed).toBe(12);
  }, 120_000);

  it('detects real runtime interaction, contrast, geometry, focus, modal, and hidden-overlay regressions + recovers cleanly', async () => {
    const avail = isLocalPlaywrightAvailable();
    if (!avail) {
      if (REQUIRE_BROWSER) throw new Error('UIFORGE_REQUIRE_BROWSER=1 but Chromium unavailable');
      return;
    }

    const regressions = [
      'EMPTY_HANDLER',
      'WRONG_RECORD',
      'FAKE_SUCCESS_ON_500',
      'POINTER_ONLY_DIV',
      'MISSING_ACCESSIBLE_NAME',
      'PLACEHOLDER_ONLY_LABEL',
      'LOW_CONTRAST_TOKEN',
      'UNDERSIZED_TARGET',
      'MODAL_NO_RESTORE',
      'PERMANENT_LOADING',
      'DUPLICATE_SUBMIT',
      'OBSCURED_FOCUS',
      'HIDDEN_OVERLAY_AXE_VIOLATION',
    ] as const;

    for (const reg of regressions) {
      const res = await runUxBrowserVerification({
        scenarioId: `SCN-NEG-${reg}`,
        kind:
          reg === 'MODAL_NO_RESTORE' || reg === 'HIDDEN_OVERLAY_AXE_VIOLATION'
            ? 'ADMIN_CONSOLE'
            : 'FINANCIAL_DASHBOARD',
        sourceContentHash: HASH,
        regression: reg,
      });
      expect(res.status, `Expected regression '${reg}' to FAIL in Chromium`).toBe('FAILED');
    }

    // Fixture-renaming independence proof (§5): opaque scenarioId yields identical real-DOM failure
    const opaqueEmpty = await runUxBrowserVerification({
      scenarioId: 'SCN-OPAQUE-ALPHA-99',
      kind: 'FINANCIAL_DASHBOARD',
      sourceContentHash: HASH,
      regression: 'EMPTY_HANDLER',
    });
    expect(opaqueEmpty.status).toBe('FAILED');
    expect(opaqueEmpty.actionObservations[0]?.handlerExecuted).toBe(false);
    expect(opaqueEmpty.labelDiagnosticsNote).toMatch(/SC 3\.3\.2/i);

    const opaqueObscured = await runUxBrowserVerification({
      scenarioId: 'SCN-OPAQUE-BETA-77',
      kind: 'FINANCIAL_DASHBOARD',
      sourceContentHash: HASH,
      regression: 'OBSCURED_FOCUS',
    });
    expect(opaqueObscured.status).toBe('FAILED');
    expect(opaqueObscured.focusChecks.focusNotObscuredVerified).toBe(false);
    expect(['FULL', 'POINTER_INTERCEPTED']).toContain(
      opaqueObscured.focusChecks.focusObscurationKind,
    );

    // Recovery proof: restoring clean Phase 09 token recovers cleanly!
    const recovered = await runUxBrowserVerification({
      scenarioId: 'SCN-RECOVERED',
      kind: 'FINANCIAL_DASHBOARD',
      sourceContentHash: HASH,
      regression: 'NONE',
    });
    expect(recovered.status).toBe('PASSED');
    expect(recovered.focusChecks.focusObscurationKind).toBe('NONE');
  }, 240_000);
});
