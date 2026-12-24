import {
  type AnalysisRun,
  type DesignBrief,
  type ProductSpecification,
  type ProductSpecificationSnapshot,
  type RequirementIntelligenceResult,
  type SpecificationValidationReport,
  type Task,
  UIForgeError,
  ErrorCode,
  ErrorCategory,
} from '@uiforge/contracts';
import {
  RequirementIntelligenceEngine,
  type ClarificationAnswer,
  type RequirementInput,
  type RequirementInterpreterAdapter,
} from '@uiforge/design-engine';
import { ProjectAnalyzer } from '@uiforge/project-analyzer';
import { TaskStateMachine } from './state-machine.js';

export interface RunAnalysisOptions {
  rootPath: string;
  projectId?: string;
  sessionId?: string;
}

export interface AnalysisWorkflowResult {
  task: Task;
  analysis: AnalysisRun;
}

export interface RunRequirementIntelligenceOptions {
  input: RequirementInput;
  rootPath?: string;
  projectName?: string;
  targetApplication?: string;
  previousResult?: RequirementIntelligenceResult;
  clarificationAnswers?: ClarificationAnswer[];
  adapter?: RequirementInterpreterAdapter;
  sessionId?: string;
  signal?: AbortSignal;
}

export interface RequirementIntelligenceWorkflowResult {
  task: Task;
  requirements: RequirementIntelligenceResult;
  specification: string;
  designBrief: DesignBrief;
}

export interface SpecificationWorkflowOptions extends RunRequirementIntelligenceOptions {
  previousSnapshot?: ProductSpecificationSnapshot;
  originalUserIntent?: string;
}

export interface SpecificationWorkflowResult extends RequirementIntelligenceWorkflowResult {
  productSpecification: ProductSpecification;
  validation: SpecificationValidationReport;
  snapshot: ProductSpecificationSnapshot;
  productSpecificationMarkdown: string;
}

export class UIForgeCoordinator {
  public async executeAnalysis(options: RunAnalysisOptions): Promise<AnalysisWorkflowResult> {
    const sm = new TaskStateMachine('ANALYZE', options.sessionId);

    try {
      sm.transitionTo('INITIALIZING', 10);

      const analyzer = new ProjectAnalyzer({
        rootPath: options.rootPath,
        projectId: options.projectId,
      });

      sm.transitionTo('EXECUTING', 40);
      const analysis = await analyzer.scan();

      sm.transitionTo('COMPLETED', 100);

      return {
        task: sm.getSnapshot(),
        analysis,
      };
    } catch (error) {
      sm.transitionTo('FAILED');
      if (error instanceof UIForgeError) {
        throw error;
      }
      throw new UIForgeError({
        code: ErrorCode.ERR_ORCHESTRATION_TASK_FAILED,
        category: ErrorCategory.ORCHESTRATION,
        message: `Analysis workflow failed: ${(error as Error).message}`,
        cause: error,
      });
    }
  }

  /**
   * Coordinates greenfield or brownfield Requirement Intelligence workflows.
   * In brownfield mode (rootPath supplied), runs Phase 06 ProjectAnalyzer read-only
   * first and feeds Contract 29 into @uiforge/design-engine without coupling Level 3 to Level 2.
   */
  public async executeRequirementIntelligence(
    options: RunRequirementIntelligenceOptions,
  ): Promise<RequirementIntelligenceWorkflowResult> {
    const sm = new TaskStateMachine('DESIGN', options.sessionId);

    try {
      sm.transitionTo('INITIALIZING', 10);

      let projectAnalysis;
      if (options.rootPath) {
        const analyzer = new ProjectAnalyzer({
          rootPath: options.rootPath,
          targetApplication: options.targetApplication,
          signal: options.signal,
        });
        sm.transitionTo('EXECUTING', 35);
        projectAnalysis = await analyzer.analyze();
      } else {
        sm.transitionTo('EXECUTING', 35);
      }

      const engine = new RequirementIntelligenceEngine();
      const requirements = await engine.analyze({
        input: options.input,
        projectName: options.projectName,
        projectAnalysis,
        previousResult: options.previousResult,
        clarificationAnswers: options.clarificationAnswers,
        adapter: options.adapter,
        signal: options.signal,
      });

      const specification = engine.generateSpecification(requirements);
      const designBrief = engine.toDesignBrief(requirements);

      sm.transitionTo('COMPLETED', 100);

      return {
        task: sm.getSnapshot(),
        requirements,
        specification,
        designBrief,
      };
    } catch (error) {
      sm.transitionTo('FAILED');
      if (error instanceof UIForgeError) {
        throw error;
      }
      throw new UIForgeError({
        code: ErrorCode.ERR_ORCHESTRATION_TASK_FAILED,
        category: ErrorCategory.ORCHESTRATION,
        message: `Requirement intelligence workflow failed: ${(error as Error).message}`,
        cause: error,
      });
    }
  }

  /**
   * Coordinates end-to-end Phase 07.1–07.5 workflow: optional Phase 06 brownfield analysis,
   * Requirement Intelligence, Clarification/Decomposition, Contract 31 ProductSpecification,
   * Phase 07.5 validation, and immutable SHA-256 snapshot lineage.
   */
  public async executeSpecificationWorkflow(
    options: SpecificationWorkflowOptions,
  ): Promise<SpecificationWorkflowResult> {
    const sm = new TaskStateMachine('DESIGN', options.sessionId);

    try {
      sm.transitionTo('INITIALIZING', 10);

      let projectAnalysis;
      if (options.rootPath) {
        const analyzer = new ProjectAnalyzer({
          rootPath: options.rootPath,
          targetApplication: options.targetApplication,
          signal: options.signal,
        });
        sm.transitionTo('EXECUTING', 30);
        projectAnalysis = await analyzer.analyze();
      } else {
        sm.transitionTo('EXECUTING', 30);
      }

      const engine = new RequirementIntelligenceEngine();
      const requirements = await engine.analyze({
        input: options.input,
        projectName: options.projectName,
        projectAnalysis,
        previousResult: options.previousResult,
        clarificationAnswers: options.clarificationAnswers,
        adapter: options.adapter,
        signal: options.signal,
      });

      const specification = engine.generateSpecification(requirements);
      const designBrief = engine.toDesignBrief(requirements);
      const built = engine.buildProductSpecification(requirements, {
        originalUserIntent: options.originalUserIntent,
        previousSnapshot: options.previousSnapshot,
      });

      sm.transitionTo('COMPLETED', 100);

      return {
        task: sm.getSnapshot(),
        requirements,
        specification,
        designBrief,
        productSpecification: built.specification,
        validation: built.validation,
        snapshot: built.snapshot,
        productSpecificationMarkdown: built.markdown,
      };
    } catch (error) {
      sm.transitionTo('FAILED');
      if (error instanceof UIForgeError) {
        throw error;
      }
      throw new UIForgeError({
        code: ErrorCode.ERR_ORCHESTRATION_TASK_FAILED,
        category: ErrorCategory.ORCHESTRATION,
        message: `Specification workflow failed: ${(error as Error).message}`,
        cause: error,
      });
    }
  }
}
