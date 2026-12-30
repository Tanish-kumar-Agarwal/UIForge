# Tokens

`tokens.json` in Design Tokens Community Group (DTCG) 2025.10 format (community group specification/report, not a W3C Recommendation) is the source. CSS, the Tailwind theme, and the types are build output. `@uiforge/tokens` now exists for **Phase 09.1 token architecture, validation, contrast evaluation, DTCG interoperability, and brownfield preservation** (see **uiforge-design-tokens**). Style Dictionary v5.8.0 compilation, CSS/Tailwind emission, and computed-browser proofs remain deferred. `DtcgTokenSchema` (Contract 3) and `DesignTokenArchitectureSchema` (Contract 38) exist.

- **Never edit output.** A wrong value in `globals.css` is fixed in `tokens.json`.
- **Never invent a format.** Use `$value`, `$type`, and `$description`. Alias with `{color.primitive.blue.500}`.
- **Three tiers, one direction.** Component tokens alias semantic tokens. Semantic tokens alias primitives. A component token that holds a raw hex value skipped a tier.
- **Resolve aliases before you validate.** Report a cycle or a missing target as `ERR_VALIDATION_TOKEN_SYNTAX` and name the full alias path.
- **Check contrast on resolved pairs, per theme.** A pair that passes in light can fail in dark. The floor is 4.5:1 for text, and 3:1 for large text and non-text.
- **Compile with Style Dictionary.** Emit `:root` and `.dark` custom properties, a Tailwind v4 `@theme` block, and `tokens.d.ts`.
- **Treat values as hostile.** They end up in a stylesheet. Reject `javascript:` URLs, `expression(`, and anything that closes the declaration.

Prove it on a real token file: compile it, load the CSS in a browser, and read the computed value. A snapshot of the CSS text only proves the text.

**Sources:** [ADR-005](../../../../docs/architecture/ADR-005-design-knowledge-format.md).

**Added here, not in the docs:** resolve before validating, per-theme contrast on resolved pairs, and the browser proof.
