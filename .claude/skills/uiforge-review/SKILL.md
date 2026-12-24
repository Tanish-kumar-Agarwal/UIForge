---
name: uiforge-review
description: "Use when asked to review, audit, critique, or approve UIForge changes: a diff, uncommitted work, a branch, a PR, or the whole codebase. Finds what the CI gates pass by mistake, and proves each finding."
---

# Review

Find what breaks, and prove it. A review does not edit files. The author's description is a claim, and so is "all gates pass".

## 1. Read the whole change

Read `git status`, the full diff, and every untracked file. For a branch or a PR, diff against the merge base with `main`. Read the callers of each changed export, including the tests.

## 2. Run the gates

Run **uiforge-verify**, build first. Then check by hand what the gates pass by mistake.

| The change has | A green gate hides | Check |
| --- | --- | --- |
| A new package | An illegal import. The checker only warns on an unlisted package. | Is it in `ALLOWED_INTERNAL_IMPORTS`? |
| A new dependency | A blocked licence. `check-licenses.mjs` skips `UNKNOWN` and uses hardcoded fallbacks for `zod` / `@modelcontextprotocol/sdk`. | Read the licence in the installed package. |
| A new contract field | Consumer tests that ran against an old `dist/`. | Build, then test. |
| An error that gets serialized or parsed | `ErrorSchema` rejects every real `ErrorCode`. | Parse one real error. |
| A changed `package.json` | A stale lockfile, which stops CI at install. | Run `pnpm install --frozen-lockfile` in a scratch copy. |
| A change users of a package can observe | A missing changeset. | Look in `.changeset/`. |
| `any` | Lint only warns. | Read the warnings. |
| A new file read | Nothing checks containment. | Does it use `safeReadFile`? |
| A new `catch` | Nothing checks for lost failures. | Can the caller tell "empty" from "failed"? |

For each file the diff touches, open the skill that **uiforge-mode** routes it to. Check the change against that skill's rules and its known conflicts.

## 3. Prove each finding

Write the input that breaks it. Then label how you know:

- **Ran.** You executed it. Paste the output.
- **Read.** You traced it to a `file:line`, and nothing on the path prevents it.
- **Guess.** Neither. Turn it into one of the other two, or drop it to a question.

Run scripts from a scratch directory, never from the repo. Drop any finding you can disprove.

## 4. Rank

| Severity | Meaning |
| --- | --- |
| Blocker | Loses or leaks user data, writes without approval, breaks a shipped contract, or ships a blocked licence |
| Major | Wrong result, crash on real input, illegal import, or a failure reported as success |
| Minor | Works today and costs the next person: a bare `Error`, a missing test, dead code |

Style that Prettier or ESLint owns is not a finding. A defect that was there before the change is listed separately.

## Reply

Start with the verdict: ship, fix first, or rethink. Then list the findings, worst first:

```
[Blocker] path/file.ts:12  What breaks.
  Input: what triggers it
  Evidence: Ran | Read, with the output or the line
  Fix: the smallest change
```

After the findings, list what you checked and cleared, and what you did not check. No findings is a valid result. Never pad the list.

**Added here, not in the docs:** the severity levels, the evidence labels, and the reply format.

**Sources:** [testing standards](../../../docs/engineering/testing-standards.md), [security standards](../../../docs/engineering/security-standards.md), [`ci.yml`](../../../.github/workflows/ci.yml).
