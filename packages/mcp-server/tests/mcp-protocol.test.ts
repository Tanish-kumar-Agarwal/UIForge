import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as os from 'node:os';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { McpToolEnvelopeSchema } from '@uiforge/contracts';
import { createMCPServer } from '../src/index.js';

const EXPECTED_TOOLS = [
  'scan_project',
  'analyze_requirements',
  'build_product_specification',
  'build_ux_architecture',
  'evaluate_ux_intelligence',
];

describe('@uiforge/mcp-server — InMemory & Real Stdio Subprocess Protocol Verification', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'uiforge-mcp-test-'));
    fs.writeFileSync(
      path.join(tmpDir, 'package.json'),
      JSON.stringify(
        {
          name: 'fixture-app',
          dependencies: { next: '15.1.0', tailwindcss: '^4.0.0' },
        },
        null,
        2,
      ),
    );
    const appDir = path.join(tmpDir, 'app');
    fs.mkdirSync(appDir);
    fs.writeFileSync(path.join(appDir, 'page.tsx'), 'export default () => <div>Home</div>;');
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('exposes all 5 read-only tools via InMemoryTransport with strict Zod validation and Contract 62 envelopes', async () => {
    const server = createMCPServer();
    const client = new Client(
      { name: 'uiforge-test-client', version: '0.1.0' },
      { capabilities: {} },
    );
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);

    try {
      const toolsResponse = await client.listTools();
      expect(toolsResponse.tools.map((t) => t.name)).toEqual(EXPECTED_TOOLS);

      // 1. Legacy scan_project payload shape preserved verbatim
      const scanRes = await client.callTool({
        name: 'scan_project',
        arguments: { rootPath: tmpDir },
      });
      expect(scanRes.isError).toBeFalsy();
      const scanParsed = JSON.parse((scanRes.content[0] as { text: string }).text);
      expect(scanParsed.task.status).toBe('COMPLETED');
      expect(scanParsed.analysis.detectedFramework).toBe('next');
      expect(scanParsed.analysis.stylingStrategy).toBe('tailwind');
      expect(scanParsed.analysis.routeCount).toBe(1);

      // 2. scan_project error handling preserved
      const scanBad = await client.callTool({
        name: 'scan_project',
        arguments: { rootPath: path.join(tmpDir, 'non-existent-folder') },
      });
      expect(scanBad.isError).toBe(true);
      expect((scanBad.content[0] as { text: string }).text).toContain('scan_project failed');

      // 3. scan_project rejects unexpected extra arg under .strict()
      const scanExtra = await client.callTool({
        name: 'scan_project',
        arguments: { rootPath: tmpDir, unexpected: true },
      });
      expect(scanExtra.isError).toBe(true);

      // 4. analyze_requirements
      const reqRes = await client.callTool({
        name: 'analyze_requirements',
        arguments: {
          input: 'Build an accessible B2B invoice dashboard without dark patterns',
          rootPath: tmpDir,
        },
      });
      expect(reqRes.isError).toBeFalsy();
      const reqEnv = McpToolEnvelopeSchema.parse(
        JSON.parse((reqRes.content[0] as { text: string }).text),
      );
      expect(reqEnv.ok).toBe(true);
      expect(reqEnv.readOnly).toBe(true);
      expect(reqEnv.provenance.agentNeutral).toBe(true);
      expect(reqEnv.outputContract).toBe('uiforge.contract.requirement-intelligence.v1');

      // 5. build_product_specification
      const specRes = await client.callTool({
        name: 'build_product_specification',
        arguments: {
          input: 'Build a clinician scheduling portal with WCAG focus support',
          rootPath: tmpDir,
        },
      });
      expect(specRes.isError).toBeFalsy();
      const specEnv = McpToolEnvelopeSchema.parse(
        JSON.parse((specRes.content[0] as { text: string }).text),
      );
      expect(specEnv.ok).toBe(true);
      expect(specEnv.outputContract).toBe('uiforge.contract.product-specification.v1');

      // 6. build_ux_architecture
      const uxRes = await client.callTool({
        name: 'build_ux_architecture',
        arguments: { input: 'Build a developer documentation portal with search and sidebar nav' },
      });
      expect(uxRes.isError).toBeFalsy();
      const uxEnv = McpToolEnvelopeSchema.parse(
        JSON.parse((uxRes.content[0] as { text: string }).text),
      );
      expect(uxEnv.ok).toBe(true);
      expect(uxEnv.outputContract).toBe('uiforge.contract.ux-architecture.v1');

      // 7. evaluate_ux_intelligence
      const evalRes = await client.callTool({
        name: 'evaluate_ux_intelligence',
        arguments: {
          input: 'Build an e-commerce checkout flow with inline validation',
          declareConceptualOnly: true,
        },
      });
      expect(evalRes.isError).toBeFalsy();
      const evalEnv = McpToolEnvelopeSchema.parse(
        JSON.parse((evalRes.content[0] as { text: string }).text),
      );
      expect(evalEnv.ok).toBe(true);
      expect(evalEnv.outputContract).toBe('uiforge.contract.functional-ux-score.v1');

      // 8. Bad input returns Contract 62 envelope with isError=true
      const badReq = await client.callTool({
        name: 'analyze_requirements',
        arguments: { badArg: 123 },
      });
      expect(badReq.isError).toBe(true);
      const badEnv = McpToolEnvelopeSchema.parse(
        JSON.parse((badReq.content[0] as { text: string }).text),
      );
      expect(badEnv.ok).toBe(false);
      expect(badEnv.error?.code).toBe('ERR_VALIDATION_SCHEMA_MISMATCH');

      // 9. Unknown tool returns Contract 62 error envelope
      const unknown = await client.callTool({ name: 'delete_everything', arguments: {} });
      expect(unknown.isError).toBe(true);
      const unkEnv = McpToolEnvelopeSchema.parse(
        JSON.parse((unknown.content[0] as { text: string }).text),
      );
      expect(unkEnv.ok).toBe(false);
    } finally {
      await client.close();
      await server.close();
    }
  });

  it('connects over REAL stdio subprocess transport (LEVEL_4_MCP_PROTOCOL)', async () => {
    const cliEntry = path.resolve(import.meta.dirname, '..', 'dist', 'cli.js');
    expect(fs.existsSync(cliEntry)).toBe(true);

    const transport = new StdioClientTransport({
      command: process.execPath,
      args: [cliEntry],
      cwd: tmpDir,
      stderr: 'pipe',
    });
    const client = new Client(
      { name: 'uiforge-stdio-probe', version: '0.1.0' },
      { capabilities: {} },
    );

    await client.connect(transport);
    try {
      const listed = await client.listTools();
      expect(listed.tools.map((t) => t.name)).toEqual(EXPECTED_TOOLS);

      const scan = await client.callTool({ name: 'scan_project', arguments: { rootPath: tmpDir } });
      expect(scan.isError).toBeFalsy();
      const parsedScan = JSON.parse((scan.content[0] as { text: string }).text);
      expect(parsedScan.analysis.detectedFramework).toBe('next');

      const req = await client.callTool({
        name: 'analyze_requirements',
        arguments: { input: 'Build an accessible invoice portal', rootPath: tmpDir },
      });
      expect(req.isError).toBeFalsy();
      const env = McpToolEnvelopeSchema.parse(
        JSON.parse((req.content[0] as { text: string }).text),
      );
      expect(env.ok).toBe(true);
      expect(env.readOnly).toBe(true);
    } finally {
      await client.close();
    }
  }, 30_000);
});
