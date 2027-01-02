import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import {
  CallToolRequestSchema,
  LATEST_PROTOCOL_VERSION,
  ListToolsRequestSchema,
  type Tool,
} from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import {
  ClarificationAnswerSchema,
  McpToolEnvelopeSchema,
  StructuredRequirementInputSchema,
  UIForgeError,
  type McpToolEnvelope,
} from '@uiforge/contracts';
import { UIForgeCoordinator } from '@uiforge/core';

export interface MCPServerOptions {
  coordinator?: UIForgeCoordinator;
}

const ENGINE_VERSION = '0.1.0';

const ConversationMessageInputSchema = z
  .object({
    role: z.enum(['user', 'assistant', 'system']),
    content: z.string().min(1).max(20_000),
  })
  .strict();

const RequirementInputArgSchema = z.union([
  z.string().min(1).max(100_000),
  StructuredRequirementInputSchema,
  z.array(ConversationMessageInputSchema).min(1).max(100),
]);

const ScanProjectInputSchema = z
  .object({
    rootPath: z.string().min(1).max(500),
    projectId: z.string().min(1).max(120).optional(),
  })
  .strict();

const RequirementWorkflowInputSchema = z
  .object({
    input: RequirementInputArgSchema,
    rootPath: z.string().min(1).max(500).optional(),
    projectName: z.string().min(1).max(160).optional(),
    targetApplication: z.string().min(1).max(160).optional(),
    clarificationAnswers: z.array(ClarificationAnswerSchema).max(100).optional(),
    sessionId: z.string().min(1).max(120).optional(),
  })
  .strict();

const SpecificationWorkflowInputSchema = RequirementWorkflowInputSchema.extend({
  originalUserIntent: z.string().min(1).max(100_000).optional(),
}).strict();

const UxWorkflowInputSchema = SpecificationWorkflowInputSchema.extend({
  includeDesignDecision: z.boolean().optional(),
  declareConceptualOnly: z.boolean().optional(),
}).strict();

const REQUIREMENT_WORKFLOW_JSON_SCHEMA = {
  type: 'object' as const,
  properties: {
    input: {
      description:
        'Plain-text brief, structured requirement object, or conversation message array.',
    },
    rootPath: {
      type: 'string',
      description: 'Optional existing project root for read-only brownfield analysis.',
    },
    projectName: {
      type: 'string',
      description: 'Optional human-readable project name.',
    },
    targetApplication: {
      type: 'string',
      description: 'Optional monorepo target application name.',
    },
    clarificationAnswers: {
      type: 'array',
      description: 'Optional explicit answers to prior clarification questions.',
      items: { type: 'object' },
    },
    sessionId: {
      type: 'string',
      description: 'Optional caller session identifier.',
    },
  },
  required: ['input'],
  additionalProperties: false,
};

export const SCAN_PROJECT_TOOL: Tool = {
  name: 'scan_project',
  description:
    'Read-only AST-based inspection of a project directory, returning framework, router, styling conventions, component census, and route hierarchy. Does not modify project files.',
  inputSchema: {
    type: 'object',
    properties: {
      rootPath: {
        type: 'string',
        description: 'Absolute or relative path to project root directory',
      },
      projectId: {
        type: 'string',
        description: 'Optional unique identifier for the project',
      },
    },
    required: ['rootPath'],
    additionalProperties: false,
  },
};

export const ANALYZE_REQUIREMENTS_TOOL: Tool = {
  name: 'analyze_requirements',
  description:
    'Read-only requirement intelligence analysis converting raw or structured briefs into Contract 30 requirements, design brief, and clarification prompts. Does not modify project files.',
  inputSchema: REQUIREMENT_WORKFLOW_JSON_SCHEMA,
};

export const BUILD_PRODUCT_SPECIFICATION_TOOL: Tool = {
  name: 'build_product_specification',
  description:
    'Read-only workflow generating a validated Contract 31 ProductSpecification, readiness report, and SHA-256 snapshot lineage. Does not modify project files.',
  inputSchema: {
    ...REQUIREMENT_WORKFLOW_JSON_SCHEMA,
    properties: {
      ...REQUIREMENT_WORKFLOW_JSON_SCHEMA.properties,
      originalUserIntent: {
        type: 'string',
        description: 'Optional original unedited user brief for provenance preservation.',
      },
    },
  },
};

export const BUILD_UX_ARCHITECTURE_TOOL: Tool = {
  name: 'build_ux_architecture',
  description:
    'Read-only workflow producing a Contract 51 UxArchitecture covering IA, navigation, journeys, forms, states, and data interaction architecture. Does not modify project files.',
  inputSchema: {
    ...REQUIREMENT_WORKFLOW_JSON_SCHEMA,
    properties: {
      ...REQUIREMENT_WORKFLOW_JSON_SCHEMA.properties,
      originalUserIntent: { type: 'string' },
      includeDesignDecision: { type: 'boolean' },
    },
  },
};

export const EVALUATE_UX_INTELLIGENCE_TOOL: Tool = {
  name: 'evaluate_ux_intelligence',
  description:
    'Read-only end-to-end UX intelligence evaluation returning Contracts 51–55 (architecture, interaction spec, accessibility evaluation, verification plan, and 9-dim functional UX score). Does not modify project files or claim WCAG conformance without manual review.',
  inputSchema: {
    ...REQUIREMENT_WORKFLOW_JSON_SCHEMA,
    properties: {
      ...REQUIREMENT_WORKFLOW_JSON_SCHEMA.properties,
      originalUserIntent: { type: 'string' },
      includeDesignDecision: { type: 'boolean' },
      declareConceptualOnly: { type: 'boolean' },
    },
  },
};

export const UIFORGE_MCP_TOOLS: ReadonlyArray<Tool> = Object.freeze([
  SCAN_PROJECT_TOOL,
  ANALYZE_REQUIREMENTS_TOOL,
  BUILD_PRODUCT_SPECIFICATION_TOOL,
  BUILD_UX_ARCHITECTURE_TOOL,
  EVALUATE_UX_INTELLIGENCE_TOOL,
]);

function buildEnvelope(args: {
  toolName: string;
  outputContract: string;
  ok: boolean;
  readOnly: boolean;
  data?: unknown;
  error?: { code: string; message: string; remediationHint?: string };
}): McpToolEnvelope {
  return McpToolEnvelopeSchema.parse({
    $schema: 'https://schemas.uiforge.dev/v1/mcp-tool-envelope.json',
    envelopeVersion: '1.0.0',
    toolName: args.toolName,
    outputContract: args.outputContract,
    ok: args.ok,
    readOnly: args.readOnly,
    ...(args.data !== undefined ? { data: args.data } : {}),
    ...(args.error ? { error: args.error } : {}),
    provenance: {
      engineVersion: ENGINE_VERSION,
      protocolRevision: LATEST_PROTOCOL_VERSION,
      agentNeutral: true,
    },
  });
}

function envelopeResponse(envelope: McpToolEnvelope, isError = false) {
  return {
    ...(isError ? { isError: true } : {}),
    content: [
      {
        type: 'text' as const,
        text: JSON.stringify(envelope, null, 2),
      },
    ],
  };
}

function errorCodeOf(err: unknown): string {
  if (err instanceof UIForgeError) return err.code;
  return 'ERR_ORCHESTRATION_TASK_FAILED';
}

function errorMessageOf(err: unknown): string {
  if (err instanceof UIForgeError) return err.message;
  if (err instanceof Error) return err.message;
  return String(err);
}

export function createMCPServer(options: MCPServerOptions = {}): Server {
  const coordinator = options.coordinator ?? new UIForgeCoordinator();

  const server = new Server(
    {
      name: 'uiforge-mcp-server',
      version: ENGINE_VERSION,
    },
    {
      capabilities: {
        tools: {},
      },
    },
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => {
    return {
      tools: [...UIFORGE_MCP_TOOLS],
    };
  });

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: rawArgs } = request.params;
    const argsObj = rawArgs ?? {};

    if (name === 'scan_project') {
      const parsed = ScanProjectInputSchema.safeParse(argsObj);
      if (!parsed.success) {
        return {
          isError: true,
          content: [
            {
              type: 'text',
              text: `Invalid argument: 'rootPath' string is required. (${parsed.error.issues.map((i) => i.message).join('; ')})`,
            },
          ],
        };
      }
      try {
        // Keep legacy response shape for full backward compatibility with shipped scan_project callers.
        const result = await coordinator.executeAnalysis({
          rootPath: parsed.data.rootPath,
          projectId: parsed.data.projectId,
        });
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(result, null, 2),
            },
          ],
        };
      } catch (error) {
        return {
          isError: true,
          content: [
            {
              type: 'text',
              text: `scan_project failed: ${errorMessageOf(error)}`,
            },
          ],
        };
      }
    }

    if (name === 'analyze_requirements') {
      const parsed = RequirementWorkflowInputSchema.safeParse(argsObj);
      if (!parsed.success) {
        return envelopeResponse(
          buildEnvelope({
            toolName: name,
            outputContract: 'uiforge.contract.requirement-intelligence.v1',
            ok: false,
            readOnly: true,
            error: {
              code: 'ERR_VALIDATION_SCHEMA_MISMATCH',
              message: parsed.error.issues
                .map((i) => `${i.path.join('.')}: ${i.message}`)
                .join('; '),
              remediationHint:
                'Provide a valid { input, rootPath?, projectName?, clarificationAnswers? } object.',
            },
          }),
          true,
        );
      }
      try {
        const res = await coordinator.executeRequirementIntelligence(parsed.data);
        return envelopeResponse(
          buildEnvelope({
            toolName: name,
            outputContract: 'uiforge.contract.requirement-intelligence.v1',
            ok: true,
            readOnly: true,
            data: res,
          }),
        );
      } catch (err) {
        return envelopeResponse(
          buildEnvelope({
            toolName: name,
            outputContract: 'uiforge.contract.requirement-intelligence.v1',
            ok: false,
            readOnly: true,
            error: {
              code: errorCodeOf(err),
              message: errorMessageOf(err),
            },
          }),
          true,
        );
      }
    }

    if (name === 'build_product_specification') {
      const parsed = SpecificationWorkflowInputSchema.safeParse(argsObj);
      if (!parsed.success) {
        return envelopeResponse(
          buildEnvelope({
            toolName: name,
            outputContract: 'uiforge.contract.product-specification.v1',
            ok: false,
            readOnly: true,
            error: {
              code: 'ERR_VALIDATION_SCHEMA_MISMATCH',
              message: parsed.error.issues
                .map((i) => `${i.path.join('.')}: ${i.message}`)
                .join('; '),
              remediationHint:
                'Provide a valid { input, rootPath?, projectName?, originalUserIntent? } object.',
            },
          }),
          true,
        );
      }
      try {
        const res = await coordinator.executeSpecificationWorkflow(parsed.data);
        return envelopeResponse(
          buildEnvelope({
            toolName: name,
            outputContract: 'uiforge.contract.product-specification.v1',
            ok: true,
            readOnly: true,
            data: {
              task: res.task,
              productSpecification: res.productSpecification,
              validation: res.validation,
              snapshot: res.snapshot,
              productSpecificationMarkdown: res.productSpecificationMarkdown,
            },
          }),
        );
      } catch (err) {
        return envelopeResponse(
          buildEnvelope({
            toolName: name,
            outputContract: 'uiforge.contract.product-specification.v1',
            ok: false,
            readOnly: true,
            error: {
              code: errorCodeOf(err),
              message: errorMessageOf(err),
            },
          }),
          true,
        );
      }
    }

    if (name === 'build_ux_architecture') {
      const parsed = UxWorkflowInputSchema.safeParse(argsObj);
      if (!parsed.success) {
        return envelopeResponse(
          buildEnvelope({
            toolName: name,
            outputContract: 'uiforge.contract.ux-architecture.v1',
            ok: false,
            readOnly: true,
            error: {
              code: 'ERR_VALIDATION_SCHEMA_MISMATCH',
              message: parsed.error.issues
                .map((i) => `${i.path.join('.')}: ${i.message}`)
                .join('; '),
              remediationHint:
                'Provide a valid { input, rootPath?, includeDesignDecision? } object.',
            },
          }),
          true,
        );
      }
      try {
        const res = await coordinator.executeUxArchitectureWorkflow(parsed.data);
        return envelopeResponse(
          buildEnvelope({
            toolName: name,
            outputContract: 'uiforge.contract.ux-architecture.v1',
            ok: true,
            readOnly: true,
            data: {
              task: res.task,
              uxArchitecture: res.uxArchitecture,
              uxArchitectureMarkdown: res.uxArchitectureMarkdown,
            },
          }),
        );
      } catch (err) {
        return envelopeResponse(
          buildEnvelope({
            toolName: name,
            outputContract: 'uiforge.contract.ux-architecture.v1',
            ok: false,
            readOnly: true,
            error: {
              code: errorCodeOf(err),
              message: errorMessageOf(err),
            },
          }),
          true,
        );
      }
    }

    if (name === 'evaluate_ux_intelligence') {
      const parsed = UxWorkflowInputSchema.safeParse(argsObj);
      if (!parsed.success) {
        return envelopeResponse(
          buildEnvelope({
            toolName: name,
            outputContract: 'uiforge.contract.functional-ux-score.v1',
            ok: false,
            readOnly: true,
            error: {
              code: 'ERR_VALIDATION_SCHEMA_MISMATCH',
              message: parsed.error.issues
                .map((i) => `${i.path.join('.')}: ${i.message}`)
                .join('; '),
              remediationHint:
                'Provide a valid { input, rootPath?, declareConceptualOnly? } object.',
            },
          }),
          true,
        );
      }
      try {
        const res = await coordinator.executeFullUxPipelineWorkflow(parsed.data);
        return envelopeResponse(
          buildEnvelope({
            toolName: name,
            outputContract: 'uiforge.contract.functional-ux-score.v1',
            ok: true,
            readOnly: true,
            data: {
              task: res.task,
              uxArchitecture: res.uxArchitecture,
              intelligence: res.intelligence,
            },
          }),
        );
      } catch (err) {
        return envelopeResponse(
          buildEnvelope({
            toolName: name,
            outputContract: 'uiforge.contract.functional-ux-score.v1',
            ok: false,
            readOnly: true,
            error: {
              code: errorCodeOf(err),
              message: errorMessageOf(err),
            },
          }),
          true,
        );
      }
    }

    return envelopeResponse(
      buildEnvelope({
        toolName: name,
        outputContract: 'uiforge.contract.mcp-tool-envelope.v1',
        ok: false,
        readOnly: true,
        error: {
          code: 'ERR_VALIDATION_SCHEMA_MISMATCH',
          message: `Tool '${name}' not recognized. Available tools: ${UIFORGE_MCP_TOOLS.map((t) => t.name).join(', ')}`,
          remediationHint: 'Call tools/list to discover valid UIForge MCP tool names.',
        },
      }),
      true,
    );
  });

  return server;
}
