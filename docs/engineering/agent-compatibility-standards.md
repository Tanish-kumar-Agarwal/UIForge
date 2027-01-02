# UIForge Engineering Standards: Cross-Agent Compatibility Verification

**Document ID:** `UIF-ENG-STD-035`  
**Contract:** `uiforge.contract.agent-compatibility.v1` (Contract 60)  
**Owner Package:** `@uiforge/agent-sdk`

---

## 1. Ten Compatibility Dimensions

Every compatibility matrix record covers all 10 dimensions:
`INSTALLATION`, `SKILL_DISCOVERY`, `RULE_LOADING`, `MCP_CONNECTIVITY`, `TOOL_EXECUTION`, `CONTEXT_HANDLING`, `ERROR_HANDLING`, `UPDATE_AND_UNINSTALL`, `CONFLICT_DETECTION`, and `VERSION_COMPATIBILITY`.

## 2. Five-Level Evidence Hierarchy

Claims must never exceed the highest level genuinely executed:

| Level | Enum | What It Proves |
| --- | --- | --- |
| Level 1 | `LEVEL_1_OFFICIAL_DOCS` | Verified against dated official vendor documentation. |
| Level 2 | `LEVEL_2_STATIC_SCHEMA` | Generated files/configs pass local Zod and syntax validation. |
| Level 3 | `LEVEL_3_INSTALLER_LIFECYCLE` | Dry-run, apply, idempotency, conflict, backup/rollback, and uninstall pass on an isolated fixture. |
| Level 4 | `LEVEL_4_MCP_PROTOCOL` | Real subprocess stdio JSON-RPC client connects to `dist/cli.js`, discovers tools, and invokes them. |
| Level 5 | `LEVEL_5_NATIVE_HOST_RUNTIME` | Actual installed host agent binary performs discovery/loading/execution without mocks. |

Mocked MCP probes (`isMocked: true`) MUST NEVER elevate `evidenceLevelAchieved` to `LEVEL_4` or `LEVEL_5`.

## 3. Honest Status Rules

- When an agent CLI is absent (e.g., `claude` not installed locally), `SKILL_DISCOVERY`, `RULE_LOADING`, and `VERSION_COMPATIBILITY` remain `RUNTIME_VERIFICATION_PENDING`.
- Unsupported native features on `generic-mcp` are recorded as `NOT_APPLICABLE_WITH_JUSTIFICATION`, never falsely marked `PASS`.
- Local CLI help/version probes (`opencode 1.19.6`, `codex 0.180.0`) establish binary detection and version compatibility (`LEVEL_2_STATIC_SCHEMA` for `VERSION_COMPATIBILITY`) without claiming native skill discovery, rule loading, or authenticated LLM turn execution.
- OpenCode `opencode.json` `mcp.servers.uiforge` parsing and live stdio connectivity (`opencode mcp list` -> `✓ uiforge connected`) are verified separately from full native LLM workflow execution. OpenCode's ~3.9s `--version` latency on Windows reflects external CLI cold process startup (not UIForge overhead).
- Automated checks never satisfy manual accessibility review (`MANUAL_REVIEW_PENDING`, `wcagConformanceClaimed: false`).
