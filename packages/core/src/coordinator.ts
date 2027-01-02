import {
  type AnalysisRun,
  type DesignBrief,
  type ImplementationExecutionResult,
  type ImplementationPlan,
  type ImplementationReadinessReport,
  type ImplementationVerificationReport,
  type ProductSpecification,
  type ProductSpecificationSnapshot,
  type RequirementIntelligenceResult,
  type SpecificationValidationReport,
  type Task,
  type UxArchitecture,
  UIForgeError,
  ErrorCode,
  ErrorCategory,
} from '@uiforge/contracts';
import {
  Phase11UxIntelligenceEngine,
  RequirementIntelligenceEngine,
  UxArchitectureEngine,
  selectDirectionAndRecordDecision,
  type ClarificationAnswer,
  type Phase11IntelligenceBundle,
  type Phase11PipelineInput,
  type RequirementInput,
  type RequirementInterpreterAdapter,
  type UxBackendCapabilities,
  type UxDeviceAndOperatingHints,
  type UxArchitectureInput,
} from '@uiforge/design-engine';
import { ProjectAnalyzer } from '@uiforge/project-analyzer';
import { TaskStateMachine } from './state-machine.js';
import { ImplementationOrchestrator } from './implementation/orchestrator.js';
import type {
  ExecuteImplementationOptions,
  PlanImplementationInput,
  VerifyImplementationInput,
} from './implementation/types.js';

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

export interface UxArchitectureWorkflowOptions extends SpecificationWorkflowOptions {
  includeDesignDecision?: boolean;
  backendCapabilities?: UxBackendCapabilities;
  operatingHints?: UxDeviceAndOperatingHints;
  explicitFlags?: UxArchitectureInput['explicitFlags'];
  tokenArchitecture?: UxArchitectureInput['tokenArchitecture'];
  typographySystem?: UxArchitectureInput['typographySystem'];
  colorSystem?: UxArchitectureInput['colorSystem'];
  layoutSystem?: UxArchitectureInput['layoutSystem'];
  motionSystem?: UxArchitectureInput['motionSystem'];
  componentDescriptors?: UxArchitectureInput['componentDescriptors'];
  compositions?: UxArchitectureInput['compositions'];
  verificationReports?: UxArchitectureInput['verificationReports'];
}

export interface UxArchitectureWorkflowResult extends SpecificationWorkflowResult {
  uxArchitecture: UxArchitecture;
  uxArchitectureMarkdown: string;
}

export interface FullUxPipelineWorkflowOptions extends UxArchitectureWorkflowOptions {
  sourceRevisionHash?: string;
  verificationPolicyVersion?: string;
  actionObservations?: Phase11PipelineInput['actionObservations'];
  playwrightRuns?: Phase11PipelineInput['playwrightRuns'];
  contrastPairs?: Phase11PipelineInput['contrastPairs'];
  staticSignals?: Phase11PipelineInput['staticSignals'];
  manualReviewEvidence?: Phase11PipelineInput['manualReviewEvidence'];
  requireManualReview?: boolean;
  declareConceptualOnly?: boolean;
  repeatedRowSamples?: Phase11PipelineInput['repeatedRowSamples'];
  dynamicOrThirdPartyControls?: Phase11PipelineInput['dynamicOrThirdPartyControls'];
}

export interface FullUxPipelineWorkflowResult extends UxArchitectureWorkflowResult {
  intelligence: Phase11IntelligenceBundle;
}

export interface ImplementationWorkflowOptions {
  planInput: PlanImplementationInput;
  executeOptions?: Omit<ExecuteImplementationOptions, 'plan'>;
  evidence?: VerifyImplementationInput['evidence'];
  sourceFiles?: VerifyImplementationInput['sourceFiles'];
  sessionId?: string;
}

export interface ImplementationWorkflowResult {
  task: Task;
  plan: ImplementationPlan;
  execution: ImplementationExecutionResult;
  verification?: ImplementationVerificationReport;
  readiness: ImplementationReadinessReport;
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

  /**
   * Coordinates end-to-end Phase 06 (optional read-only) -> Phase 07 -> Phase 08 (optional) ->
   * Phase 11.1 UX Architecture workflow while keeping Level 2/3 engines strictly decoupled.
   */
  public async executeUxArchitectureWorkflow(
    options: UxArchitectureWorkflowOptions,
  ): Promise<UxArchitectureWorkflowResult> {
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
        sm.transitionTo('EXECUTING', 25);
        projectAnalysis = await analyzer.analyze();
      } else {
        sm.transitionTo('EXECUTING', 25);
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

      const phase08 =
        options.includeDesignDecision !== false
          ? await selectDirectionAndRecordDecision(built.specification, { projectAnalysis })
          : undefined;

      const uxEngine = new UxArchitectureEngine();
      const uxArchitecture = uxEngine.generate({
        specification: built.specification,
        specificationHash: built.snapshot.contentHash,
        projectAnalysis,
        designContext: phase08?.context,
        designDecisionRecord: phase08?.decision,
        tokenArchitecture: options.tokenArchitecture,
        typographySystem: options.typographySystem,
        colorSystem: options.colorSystem,
        layoutSystem: options.layoutSystem,
        motionSystem: options.motionSystem,
        componentDescriptors: options.componentDescriptors,
        compositions: options.compositions,
        verificationReports: options.verificationReports,
        backendCapabilities: options.backendCapabilities,
        operatingHints: options.operatingHints,
        explicitFlags: options.explicitFlags,
      });
      const uxArchitectureMarkdown = uxEngine.renderReport(uxArchitecture);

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
        uxArchitecture,
        uxArchitectureMarkdown,
      };
    } catch (error) {
      sm.transitionTo('FAILED');
      if (error instanceof UIForgeError) {
        throw error;
      }
      throw new UIForgeError({
        code: ErrorCode.ERR_ORCHESTRATION_TASK_FAILED,
        category: ErrorCategory.ORCHESTRATION,
        message: `UX architecture workflow failed: ${(error as Error).message}`,
        cause: error,
      });
    }
  }

  /**
   * Coordinates Phase 06 (optional) -> Phase 07 -> Phase 08 -> Phase 11.1 -> Phase 11.2–11.5
   * while consuming Phase 09 and Phase 10 artifacts exclusively as Level 0 @uiforge/contracts DTOs.
   */
  public async executeFullUxPipelineWorkflow(
    options: FullUxPipelineWorkflowOptions,
  ): Promise<FullUxPipelineWorkflowResult> {
    const uxRes = await this.executeUxArchitectureWorkflow(options);
    const engine = new Phase11UxIntelligenceEngine();
    const intelligence = engine.evaluate({
      uxArchitecture: uxRes.uxArchitecture,
      sourceRevisionHash: options.sourceRevisionHash,
      verificationPolicyVersion: options.verificationPolicyVersion,
      typographySystem: options.typographySystem,
      colorSystem: options.colorSystem,
      layoutSystem: options.layoutSystem,
      motionSystem: options.motionSystem,
      componentDescriptors: options.componentDescriptors,
      verificationReports: options.verificationReports,
      actionObservations: options.actionObservations,
      playwrightRuns: options.playwrightRuns,
      contrastPairs: options.contrastPairs,
      staticSignals: options.staticSignals,
      manualReviewEvidence: options.manualReviewEvidence,
      requireManualReview: options.requireManualReview,
      declareConceptualOnly: options.declareConceptualOnly,
      repeatedRowSamples: options.repeatedRowSamples,
      dynamicOrThirdPartyControls: options.dynamicOrThirdPartyControls,
    });
    return { ...uxRes, intelligence };
  }

  /**
   * Coordinates Phase 13.1–13.3 Implementation Planning, safe Preview/Apply Execution,
   * Observed Disk Manifest reconciliation, and Source-to-Render Verification.
   */
  public executeImplementationWorkflow(
    options: ImplementationWorkflowOptions,
  ): ImplementationWorkflowResult {
    const sm = new TaskStateMachine(
      options.planInput.projectMode === 'BROWNFIELD' ? 'IMPROVE' : 'GENERATE',
      options.sessionId,
    );
    try {
      sm.transitionTo('INITIALIZING', 10);
      const orchestrator = new ImplementationOrchestrator();
      sm.transitionTo('EXECUTING', 50);
      const bundle = orchestrator.run({
        planInput: options.planInput,
        executeOptions: options.executeOptions,
        evidence: options.evidence,
        sourceFiles: options.sourceFiles,
      });
      sm.transitionTo('COMPLETED', 100);
      return {
        task: sm.getSnapshot(),
        ...bundle,
      };
    } catch (error) {
      sm.transitionTo('FAILED');
      if (error instanceof UIForgeError) {
        throw error;
      }
      throw new UIForgeError({
        code: ErrorCode.ERR_ORCHESTRATION_TASK_FAILED,
        category: ErrorCategory.ORCHESTRATION,
        message: `Implementation workflow failed: ${(error as Error).message}`,
        cause: error,
      });
    }
  }
}
