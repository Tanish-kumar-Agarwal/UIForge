---
name: uiforge-errors
description: "Use when throwing, catching, wrapping, or returning an error in UIForge code, or when adding an error code. Every failure is a UIForgeError with a code the caller can branch on."
---

# Errors

Throw `UIForgeError` from `@uiforge/contracts`. Never throw a bare `Error`. The reader is usually an agent, and an agent branches on `code`, not on prose.

```ts
throw new UIForgeError({
  code: ErrorCode.ERR_SECURITY_PATH_TRAVERSAL,
  category: ErrorCategory.SECURITY,
  message: `Path escapes project root: ${target}`,
  remediationHint: 'Pass a path inside rootPath',
});
```

- **Pick the code from `packages/contracts/src/errors.ts`.** Add one only when a caller would act differently on it. Never reuse a code whose meaning is merely close.
- **Always write `remediationHint`.** Say what the caller does next. If you cannot, the message is not specific enough.
- **Set `fatal` on purpose.** It defaults to `true`, which aborts the transaction.
- **Wrap once, at the boundary.** Rethrow a `UIForgeError` untouched. Wrap anything else and pass the original as `cause`. `packages/core/src/coordinator.ts` shows the pattern.
- **Never swallow.** A scan that skips a file records the reason in `SkippedFileSchema`. An empty `catch` hides a hole in the result.
- **Test the code, not the message.**

## Known conflicts

- The ADRs name `UIF-ERR-TOCTOU-CONFLICT` and `uiforge.error.approval_required`. Neither exists. For approval, use `ERR_SECURITY_APPROVAL_REQUIRED`. For an external edit, add a code in the `ERR-<AREA>-<NAME>` form.
- `packages/mcp-server/src/server.ts` returns only `error.message` and drops the code and the hint. New tools return `error.toJSON()`.

**Added here, not in the docs:** when to add a code, and testing the code instead of the message.

**Sources:** [error handling standards](../../../docs/engineering/error-handling-standards.md), [ADR-008](../../../docs/architecture/ADR-008-project-safety.md).
