# Browser evaluation

Code that compiles is not a page that works. Evaluate the rendered page in a real browser. The `browser-eval` package does not exist yet.

## Run

1. Use Playwright with Chromium. JSDOM has no layout, so it cannot answer a layout question.
2. Render at 375, 768, 1280, and 1920 px wide.
3. Make the render repeatable: fixed device pixel ratio, `--font-render-hinting=none`, fonts loaded, and animation off.
4. Capture the same page twice with no change. If the two differ, fix the capture before you diff anything.
5. Diff with `pixelmatch` against the baseline. Audit with `@axe-core/playwright`.
6. Collect console errors and failed requests. A pretty screenshot with a 500 behind it is a failure.
7. Block `file://` navigation.

## Report

- Return findings, not a score. Each finding names the rule, the selector, the viewport, and the measured value.
- Attach evidence: the screenshot's SHA-256, the axe violations, and the console log.
- The default policy is 0 critical accessibility violations and at most 0.05% pixel mismatch.
- axe finds part of what WCAG 2.2 AA requires. Say "no violations detected". Never say "accessible" or "compliant".
- A missing browser is `ERR_BROWSER_BINARIES_MISSING` with the install command. It is never a skipped check that reads as a pass.
- Never update a baseline to make a diff go away. A person approves the new baseline.

## Known conflicts

- ADR-007 limits `@axe-core/playwright` to `devDependencies` and also has the shipped package call it. Both cannot hold. Ask the user which one wins before you add it. It is MPL-2.0, so either way the `NOTICE` entry stays.

**Sources:** [ADR-007](../../../../docs/architecture/ADR-007-evaluation-architecture.md).

**Added here, not in the docs:** capture twice, animation off, console errors as failures, and human approval of baselines.
