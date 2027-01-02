import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  OwnershipManifestSchema,
  type AgentDetectionResult,
  type OwnershipManifest,
} from '@uiforge/contracts';
import {
  NODE_FS_PORT,
  createOpenCodeAdapter,
  type AgentSdkPorts,
  type McpProbeResult,
  type NativeRuntimeEvidence,
  type ProcessPort,
} from '../src/index.js';

const CATALOG_ROOT = path.resolve(import.meta.dirname, '..', '..', '..', 'skills');
const FIXED_NOW = () => '2027-01-02T16:00:00.000Z';
const REV = 'a0b26e58551219e531144d0a751b0f19bd8b04ac';
const WORKFLOW_HASH = 'b'.repeat(64);

const OPENCODE_PROC: ProcessPort = {
  findExecutables: (name) => (name === 'opencode' ? ['/usr/bin/opencode'] : []),
  run: async () => ({ exitCode: 0, stdout: '1.19.6', stderr: '' }),
};

function makeDetection(overrides: Partial<AgentDetectionResult> = {}): AgentDetectionResult {
  return {
    agentId: 'opencode',
    installed: true,
    executablePath: '/usr/bin/opencode',
    version: '1.19.6',
    platform: 'linux',
    multipleInstallations: [],
    projectConfigPaths: ['opencode.json'],
    userConfigPaths: [],
    detectionState: 'DETECTED',
    diagnostics: [],
    probedAt: FIXED_NOW(),
    ...overrides,
  };
}

function makeProbe(overrides: Partial<McpProbeResult> = {}): McpProbeResult {
  return {
    connected: true,
    protocolRevision: '2024-11-05',
    tools: ['scan_project', 'build_product_specification'],
    isMocked: false,
    toolInvocations: [
      {
        toolName: 'scan_project',
        invoked: true,
        succeeded: true,
        contractId: 'uiforge.contract.project-analysis.v1',
        contractValidated: true,
        isMocked: false,
        agentVersion: '1.19.6',
        scope: 'PROJECT',
        revision: REV,
      },
    ],
    ...overrides,
  };
}

function makeCompleteEvidence(
  overrides: Partial<NativeRuntimeEvidence> = {},
): NativeRuntimeEvidence {
  return {
    agentId: 'opencode',
    agentVersion: '1.19.6',
    scope: 'PROJECT',
    revision: REV,
    skillDiscovery: {
      verified: true,
      isMocked: false,
      agentVersion: '1.19.6',
      scope: 'PROJECT',
      revision: REV,
      evidenceRef: 'trace://opencode/skills/session-1',
      observed: 'Host agent listed and activated design-intelligence skill natively.',
    },
    ruleLoading: {
      verified: true,
      isMocked: false,
      agentVersion: '1.19.6',
      scope: 'PROJECT',
      revision: REV,
      evidenceRef: 'trace://opencode/rules/session-1',
      observed: 'Host agent loaded AGENTS.md UIFORGE block.',
    },
    mcpInvocation: {
      verified: true,
      isMocked: false,
      agentVersion: '1.19.6',
      scope: 'PROJECT',
      revision: REV,
      evidenceRef: 'trace://opencode/mcp/session-1',
      observed: 'Host agent invoked scan_project and build_product_specification.',
      toolInvocations: [
        {
          toolName: 'scan_project',
          invoked: true,
          succeeded: true,
          contractId: 'uiforge.contract.project-analysis.v1',
          contractValidated: true,
          isMocked: false,
          agentVersion: '1.19.6',
          scope: 'PROJECT',
          revision: REV,
        },
        {
          toolName: 'build_product_specification',
          invoked: true,
          succeeded: true,
          contractId: 'uiforge.contract.product-specification.v1',
          contractValidated: true,
          isMocked: false,
          agentVersion: '1.19.6',
          scope: 'PROJECT',
          revision: REV,
        },
      ],
    },
    sharedWorkflow: {
      verified: true,
      isMocked: false,
      agentVersion: '1.19.6',
      scope: 'PROJECT',
      revision: REV,
      evidenceRef: 'trace://opencode/workflow/session-1',
      observed: 'Shared cross-agent specification workflow matched expected snapshot hash.',
      workflowContractHashes: [WORKFLOW_HASH],
    },
    ...overrides,
  };
}

describe('Phase 12 Verification Integrity — strict Level 4/5 evidence gating', () => {
  let tmpRoot: string;
  let manifest: OwnershipManifest;
  let ports: AgentSdkPorts;

  beforeEach(() => {
    tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'uiforge-ph12-vi-'));
    ports = {
      fs: NODE_FS_PORT,
      process: OPENCODE_PROC,
      catalogRoot: CATALOG_ROOT,
      platform: 'linux',
      now: FIXED_NOW,
    };
    const adapter = createOpenCodeAdapter(ports);
    const plan = adapter.plan({
      projectRoot: tmpRoot,
      scope: 'PROJECT',
      mode: 'INSTALL',
      dryRun: false,
      skillIds: ['design-intelligence'],
      mcpCommand: ['node', 'dist/cli.js'],
    });
    const tx = adapter.apply(plan, { authorized: true, agentVersion: '1.19.6' });
    expect(tx.status).toBe('APPLIED');
    manifest = OwnershipManifestSchema.parse(
      JSON.parse(
        fs.readFileSync(path.join(tmpRoot, '.uiforge/manifests/opencode-project.json'), 'utf8'),
      ),
    );
  });

  afterEach(() => {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  });

  it('keeps TOOL_EXECUTION pending when MCP connects and discovers tools without invocations', () => {
    const adapter = createOpenCodeAdapter(ports);
    const det = makeDetection();
    const caps = adapter.assessCapabilities(det, tmpRoot);
    const probeOnlyDiscovery = makeProbe({ toolInvocations: undefined });

    const val = adapter.integrationValidator.validate({
      agentId: 'opencode',
      targetRoot: tmpRoot,
      scope: 'PROJECT',
      detection: det,
      capabilities: caps,
      manifest,
      mcpProbe: probeOnlyDiscovery,
    });
    expect(val.checks.find((c) => c.checkId === 'CHK-MCP-PROTOCOL')?.status).toBe('PASS');
    expect(val.checks.find((c) => c.checkId === 'CHK-MCP-TOOL-EXECUTION')?.status).toBe(
      'UNVERIFIED',
    );
    expect(val.nativeRuntimeVerified).toBe(false);
    expect(val.evidenceLevelAchieved).toBe('LEVEL_4');

    const rep = adapter.buildCompatibilityReport({
      detection: det,
      validation: val,
      mcpProbe: probeOnlyDiscovery,
    });
    expect(rep.checks.find((c) => c.dimension === 'MCP_CONNECTIVITY')?.status).toBe('PASS');
    expect(rep.checks.find((c) => c.dimension === 'TOOL_EXECUTION')?.status).toBe(
      'RUNTIME_VERIFICATION_PENDING',
    );
    expect(rep.nativeRuntimeComplete).toBe(false);
    expect(rep.overallStatus).toBe('RUNTIME_VERIFICATION_PENDING');
  });

  it('fails TOOL_EXECUTION when invoked tool failed, lacked contract validation, or was undiscovered', () => {
    const adapter = createOpenCodeAdapter(ports);
    const det = makeDetection();
    const caps = adapter.assessCapabilities(det, tmpRoot);

    for (const badInv of [
      {
        toolName: 'scan_project',
        invoked: true,
        succeeded: false,
        contractId: 'uiforge.contract.project-analysis.v1',
        contractValidated: false,
        error: 'exit 1',
      },
      {
        toolName: 'scan_project',
        invoked: true,
        succeeded: true,
        contractId: 'uiforge.contract.project-analysis.v1',
        contractValidated: false,
      },
      {
        toolName: 'undiscovered_tool',
        invoked: true,
        succeeded: true,
        contractId: 'uiforge.contract.project-analysis.v1',
        contractValidated: true,
      },
    ]) {
      const probe = makeProbe({ toolInvocations: [badInv] });
      const val = adapter.integrationValidator.validate({
        agentId: 'opencode',
        targetRoot: tmpRoot,
        scope: 'PROJECT',
        detection: det,
        capabilities: caps,
        manifest,
        mcpProbe: probe,
      });
      expect(val.checks.find((c) => c.checkId === 'CHK-MCP-TOOL-EXECUTION')?.status).toBe('FAIL');
      const rep = adapter.buildCompatibilityReport({
        detection: det,
        validation: val,
        mcpProbe: probe,
      });
      expect(rep.checks.find((c) => c.dimension === 'TOOL_EXECUTION')?.status).toBe('FAIL');
      expect(rep.overallStatus).toBe('FAIL');
      expect(rep.nativeRuntimeComplete).toBe(false);
    }
  });

  it('rejects bare nativeDiscoveryVerified=true boolean without bound NativeRuntimeEvidence', () => {
    const adapter = createOpenCodeAdapter(ports);
    const det = makeDetection();
    const caps = adapter.assessCapabilities(det, tmpRoot);
    const probe = makeProbe();

    const val = adapter.integrationValidator.validate({
      agentId: 'opencode',
      targetRoot: tmpRoot,
      scope: 'PROJECT',
      detection: det,
      capabilities: caps,
      manifest,
      mcpProbe: probe,
      nativeDiscoveryVerified: true,
    });
    expect(val.nativeRuntimeVerified).toBe(false);
    expect(val.evidenceLevelAchieved).toBe('LEVEL_4');
    expect(val.diagnostics.some((d) => d.includes('BARE_NATIVE_BOOLEAN_REJECTED'))).toBe(true);
    expect(val.checks.find((c) => c.checkId === 'CHK-NATIVE-SKILL-DISCOVERY')?.status).toBe(
      'UNVERIFIED',
    );
    expect(val.checks.find((c) => c.checkId === 'CHK-NATIVE-RULE-LOADING')?.status).toBe(
      'UNVERIFIED',
    );
    expect(val.checks.find((c) => c.checkId === 'CHK-NATIVE-MCP-INVOCATION')?.status).toBe(
      'UNVERIFIED',
    );
    expect(val.checks.find((c) => c.checkId === 'CHK-NATIVE-SHARED-WORKFLOW')?.status).toBe(
      'UNVERIFIED',
    );

    const rep = adapter.buildCompatibilityReport({
      detection: det,
      validation: val,
      mcpProbe: probe,
      nativeDiscoveryVerified: true,
    });
    expect(rep.nativeRuntimeComplete).toBe(false);
    expect(rep.highestEvidenceLevel).not.toBe('LEVEL_5_NATIVE_HOST_RUNTIME');
    expect(rep.checks.find((c) => c.dimension === 'SKILL_DISCOVERY')?.status).toBe(
      'RUNTIME_VERIFICATION_PENDING',
    );
    expect(rep.checks.find((c) => c.dimension === 'RULE_LOADING')?.status).toBe(
      'RUNTIME_VERIFICATION_PENDING',
    );
    expect(rep.overallStatus).toBe('RUNTIME_VERIFICATION_PENDING');
  });

  it('rejects mocked or version/scope/revision-mismatched evidence from reaching Level 5', () => {
    const adapter = createOpenCodeAdapter(ports);
    const det = makeDetection();
    const caps = adapter.assessCapabilities(det, tmpRoot);
    const probe = makeProbe();

    const invalidCases: Array<[string, NativeRuntimeEvidence, McpProbeResult]> = [
      [
        'mocked skillDiscovery',
        makeCompleteEvidence({
          skillDiscovery: { ...makeCompleteEvidence().skillDiscovery!, isMocked: true },
        }),
        probe,
      ],
      ['mocked mcpProbe', makeCompleteEvidence(), makeProbe({ isMocked: true })],
      ['agentId mismatch', makeCompleteEvidence({ agentId: 'codex' }), probe],
      ['agentVersion mismatch', makeCompleteEvidence({ agentVersion: '1.18.0' }), probe],
      ['scope mismatch', makeCompleteEvidence({ scope: 'USER' }), probe],
      ['expectedRevision mismatch', makeCompleteEvidence({ revision: 'deadbeef' }), probe],
      [
        'item revision mismatch against bundle',
        makeCompleteEvidence({
          ruleLoading: { ...makeCompleteEvidence().ruleLoading!, revision: 'other-rev' },
        }),
        probe,
      ],
      [
        'invalid workflowContractHashes',
        makeCompleteEvidence({
          sharedWorkflow: {
            ...makeCompleteEvidence().sharedWorkflow!,
            workflowContractHashes: ['not-a-sha256'],
          },
        }),
        probe,
      ],
    ];

    for (const [label, ev, p] of invalidCases) {
      const val = adapter.integrationValidator.validate({
        agentId: 'opencode',
        targetRoot: tmpRoot,
        scope: 'PROJECT',
        detection: det,
        capabilities: caps,
        manifest,
        mcpProbe: p,
        nativeEvidence: ev,
        expectedRevision: REV,
      });
      expect(val.nativeRuntimeVerified, label).toBe(false);
      expect(val.evidenceLevelAchieved, label).not.toBe('LEVEL_5');

      const rep = adapter.buildCompatibilityReport({
        detection: det,
        validation: val,
        mcpProbe: p,
        nativeEvidence: ev,
        expectedRevision: REV,
      });
      expect(rep.nativeRuntimeComplete, label).toBe(false);
      expect(rep.highestEvidenceLevel, label).not.toBe('LEVEL_5_NATIVE_HOST_RUNTIME');
      expect(rep.overallStatus, label).toBe('FAIL');
    }
  });

  it('tracks partial native evidence independently and never emits overall PASS when partial or missing', () => {
    const adapter = createOpenCodeAdapter(ports);
    const det = makeDetection();
    const caps = adapter.assessCapabilities(det, tmpRoot);
    const probe = makeProbe();

    // Missing sharedWorkflow only -> skill, rule, mcp pass, workflow pending -> not complete!
    const partialEvidence = makeCompleteEvidence({ sharedWorkflow: undefined });
    const valPartial = adapter.integrationValidator.validate({
      agentId: 'opencode',
      targetRoot: tmpRoot,
      scope: 'PROJECT',
      detection: det,
      capabilities: caps,
      manifest,
      mcpProbe: probe,
      nativeEvidence: partialEvidence,
      expectedRevision: REV,
    });
    expect(valPartial.checks.find((c) => c.checkId === 'CHK-NATIVE-SKILL-DISCOVERY')?.status).toBe(
      'PASS',
    );
    expect(valPartial.checks.find((c) => c.checkId === 'CHK-NATIVE-RULE-LOADING')?.status).toBe(
      'PASS',
    );
    expect(valPartial.checks.find((c) => c.checkId === 'CHK-NATIVE-MCP-INVOCATION')?.status).toBe(
      'PASS',
    );
    expect(valPartial.checks.find((c) => c.checkId === 'CHK-NATIVE-SHARED-WORKFLOW')?.status).toBe(
      'UNVERIFIED',
    );
    expect(valPartial.nativeRuntimeVerified).toBe(false);
    expect(valPartial.evidenceLevelAchieved).toBe('LEVEL_4');

    const repPartial = adapter.buildCompatibilityReport({
      detection: det,
      validation: valPartial,
      mcpProbe: probe,
      nativeEvidence: partialEvidence,
      expectedRevision: REV,
    });
    expect(repPartial.nativeRuntimeComplete).toBe(false);
    expect(repPartial.overallStatus).toBe('RUNTIME_VERIFICATION_PENDING');

    // All 4 native evidence items present, but no manifest -> INSTALLATION is PARTIAL -> NEVER PASS!
    const valNoManifest = adapter.integrationValidator.validate({
      agentId: 'opencode',
      targetRoot: tmpRoot,
      scope: 'PROJECT',
      detection: det,
      capabilities: caps,
      mcpProbe: probe,
      nativeEvidence: makeCompleteEvidence(),
      expectedRevision: REV,
    });
    expect(valNoManifest.nativeRuntimeVerified).toBe(false);
    const repNoManifest = adapter.buildCompatibilityReport({
      detection: det,
      validation: valNoManifest,
      mcpProbe: probe,
      nativeEvidence: makeCompleteEvidence(),
      expectedRevision: REV,
    });
    expect(repNoManifest.checks.find((c) => c.dimension === 'INSTALLATION')?.status).toBe(
      'PARTIAL',
    );
    expect(repNoManifest.nativeRuntimeComplete).toBe(false);
    expect(repNoManifest.overallStatus).toBe('PARTIAL');
  });

  it('satisfies Level 5 and overall PASS only with complete, bound, unmocked evidence and clean manifest', () => {
    const adapter = createOpenCodeAdapter(ports);
    const det = makeDetection();
    const caps = adapter.assessCapabilities(det, tmpRoot);
    const probe = makeProbe();
    const ev = makeCompleteEvidence();

    const val = adapter.integrationValidator.validate({
      agentId: 'opencode',
      targetRoot: tmpRoot,
      scope: 'PROJECT',
      detection: det,
      capabilities: caps,
      manifest,
      mcpProbe: probe,
      nativeEvidence: ev,
      expectedRevision: REV,
    });
    expect(val.valid).toBe(true);
    expect(val.integrityStatus).toBe('CLEAN');
    expect(val.evidenceLevelAchieved).toBe('LEVEL_5');
    expect(val.nativeRuntimeVerified).toBe(true);
    expect(val.checks.find((c) => c.checkId === 'CHK-NATIVE-SKILL-DISCOVERY')?.status).toBe('PASS');
    expect(val.checks.find((c) => c.checkId === 'CHK-NATIVE-RULE-LOADING')?.status).toBe('PASS');
    expect(val.checks.find((c) => c.checkId === 'CHK-NATIVE-MCP-INVOCATION')?.status).toBe('PASS');
    expect(val.checks.find((c) => c.checkId === 'CHK-NATIVE-SHARED-WORKFLOW')?.status).toBe('PASS');

    const rep = adapter.buildCompatibilityReport({
      detection: det,
      validation: val,
      mcpProbe: probe,
      nativeEvidence: ev,
      expectedRevision: REV,
    });
    expect(rep.nativeRuntimeComplete).toBe(true);
    expect(rep.highestEvidenceLevel).toBe('LEVEL_5_NATIVE_HOST_RUNTIME');
    expect(rep.overallStatus).toBe('PASS');
    expect(rep.checks.find((c) => c.dimension === 'TOOL_EXECUTION')?.evidenceLevel).toBe(
      'LEVEL_5_NATIVE_HOST_RUNTIME',
    );
  });

  it('never produces overall PASS when VERSION_UNSUPPORTED fails even with complete nativeEvidence', () => {
    const adapter = createOpenCodeAdapter(ports);
    const badDet = makeDetection({ version: '0.9.0', detectionState: 'VERSION_UNSUPPORTED' });
    const caps = adapter.assessCapabilities(badDet, tmpRoot);
    const probe = makeProbe();
    const ev = makeCompleteEvidence({ agentVersion: '0.9.0' });

    const val = adapter.integrationValidator.validate({
      agentId: 'opencode',
      targetRoot: tmpRoot,
      scope: 'PROJECT',
      detection: badDet,
      capabilities: caps,
      manifest,
      mcpProbe: probe,
      nativeEvidence: ev,
      expectedRevision: REV,
    });
    expect(val.valid).toBe(false);
    expect(val.nativeRuntimeVerified).toBe(false);

    const rep = adapter.buildCompatibilityReport({
      detection: badDet,
      validation: val,
      mcpProbe: probe,
      nativeEvidence: ev,
      expectedRevision: REV,
    });
    expect(rep.overallStatus).toBe('FAIL');
    expect(rep.nativeRuntimeComplete).toBe(false);
  });

  it('keeps native verification pending when expectedRevision is missing or blank', () => {
    const adapter = createOpenCodeAdapter(ports);
    const det = makeDetection();
    const caps = adapter.assessCapabilities(det, tmpRoot);
    const probe = makeProbe();
    const ev = makeCompleteEvidence();

    for (const missingRev of [undefined, '   '] as const) {
      const val = adapter.integrationValidator.validate({
        agentId: 'opencode',
        targetRoot: tmpRoot,
        scope: 'PROJECT',
        detection: det,
        capabilities: caps,
        manifest,
        mcpProbe: probe,
        nativeEvidence: ev,
        expectedRevision: missingRev,
      });
      expect(val.nativeRuntimeVerified).toBe(false);
      expect(val.evidenceLevelAchieved).toBe('LEVEL_4');
      expect(val.checks.find((c) => c.checkId === 'CHK-NATIVE-SKILL-DISCOVERY')?.status).toBe(
        'UNVERIFIED',
      );
      expect(val.checks.find((c) => c.checkId === 'CHK-NATIVE-SHARED-WORKFLOW')?.status).toBe(
        'UNVERIFIED',
      );

      const rep = adapter.buildCompatibilityReport({
        detection: det,
        validation: val,
        mcpProbe: probe,
        nativeEvidence: ev,
        expectedRevision: missingRev,
      });
      expect(rep.nativeRuntimeComplete).toBe(false);
      expect(rep.highestEvidenceLevel).not.toBe('LEVEL_5_NATIVE_HOST_RUNTIME');
      expect(rep.overallStatus).toBe('RUNTIME_VERIFICATION_PENDING');
    }
  });
});
