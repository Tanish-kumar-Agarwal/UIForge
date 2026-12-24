---
name: uiforge-contracts
description: "Use when adding or changing a Zod schema, contract, or shared type in packages/contracts, or when a payload shape changes anywhere in UIForge. Covers versioning, breaking changes, and round-trip tests."
---

# Contracts

`packages/contracts/src/schemas.ts` is the only place a shared shape is defined. Stored snapshots and agents in the field depend on it, so a shape you ship is a shape you keep.

## Decide the change first

| Change | Allowed in v1 |
| --- | --- |
| Add an optional field | Yes |
| Add an enum value | Yes. Then find every `switch` on that enum. |
| Add a required field | No |
| Rename or remove a field, or change its type | No |
| Tighten a regex or a range | No. Old payloads stop parsing. |

A "No" row needs a `v2` contract and a pure `migrateV1ToV2(payload)`. Keep v1 readable.

## Write it

1. Define the schema, then infer the type: `export type Task = z.infer<typeof TaskSchema>`. Never write the interface by hand.
2. Put the contract id in the section banner: `uiforge.contract.<entity>.v<major>`.
3. A payload that gets stored or exported carries `$schema: https://schemas.uiforge.dev/v<major>/<entity>.json`.
4. Constrain at the schema: `.uuid()`, `.datetime()`, `.int().min(0)`, an enum over a string.
5. Use `z.unknown()` for data you do not know. The existing `z.any()` fields are debt.
6. Parse once, where the data enters. Inside, trust the type.

## Test it

Add both cases to `packages/contracts/tests/contracts.test.ts`: a valid payload that round-trips, and a malformed one that fails on the field you care about. Build the valid payload from the real producer when one exists. A hand-written fixture can agree with a wrong schema.

Other packages resolve `@uiforge/contracts` through `dist/`. Run `pnpm build` before you test a consumer, or you test the old shape.

## Known conflicts

- `ErrorSchema` accepts one hyphen in `code`. Every value in `ErrorCode` has two, so `ErrorSchema` rejects all of them. Fix the regex before you parse an error or fill `Task.error`.

**Added here, not in the docs:** the tightening row, `z.unknown()`, and payloads built from the real producer.

**Sources:** [ADR-011](../../../docs/architecture/ADR-011-versioning.md), [ADR-005](../../../docs/architecture/ADR-005-design-knowledge-format.md), [coding standards](../../../docs/engineering/coding-standards.md), [testing standards](../../../docs/engineering/testing-standards.md).
