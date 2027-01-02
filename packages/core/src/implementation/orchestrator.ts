import type {
  ImplementationExecutionResult,
  ImplementationPlan,
  ImplementationReadinessReport,
  ImplementationVerificationReport,
} from '@uiforge/contracts';
import { executeImplementation } from './brownfield-executor.js';
import { planImplementation } from './planner.js';
import type {
  CompleteImplementationBundle,
  ExecuteImplementationOptions,
  PlanImplementationInput,
  VerifyImplementationInput,
} from './types.js';
import { verifyImplementation } from './verification.js';

/**
 * Authoritative Phase 13.1–13.3 Implementation Orchestrator.
 * Coordinates pure planning, safe preview/apply execution, observed disk manifest reconciliation,
 * and source-to-render verification without duplicating upstream Phase 06–12 engines.
 */
export class ImplementationOrchestrator {
  public plan(input: PlanImplementationInput): ImplementationPlan {
    return planImplementation(input);
  }

  public execute(options: ExecuteImplementationOptions): ImplementationExecutionResult {
    return executeImplementation(options);
  }

  public verify(input: VerifyImplementationInput): {
    verification: ImplementationVerificationReport;
    readiness: ImplementationReadinessReport;
  } {
    return verifyImplementation(input);
  }

  public run(params: {
    planInput: PlanImplementationInput;
    executeOptions?: Omit<ExecuteImplementationOptions, 'plan'>;
    evidence?: VerifyImplementationInput['evidence'];
    sourceFiles?: VerifyImplementationInput['sourceFiles'];
  }): CompleteImplementationBundle {
    const plan = this.plan(params.planInput);
    const execution = this.execute({
      plan,
      workspaceRoot: params.executeOptions?.workspaceRoot ?? process.cwd(),
      mode: params.executeOptions?.mode ?? 'PREVIEW_ONLY',
      executionMechanism: params.executeOptions?.executionMechanism,
      approval: params.executeOptions?.approval,
      designSystemExport:
        params.executeOptions?.designSystemExport ?? params.planInput.designSystemExport,
      proposedFileContents: params.executeOptions?.proposedFileContents,
      expectedBaseSnapshots: params.executeOptions?.expectedBaseSnapshots,
      userModifiedPaths: params.executeOptions?.userModifiedPaths,
      injectFailureAfterOperationIndex: params.executeOptions?.injectFailureAfterOperationIndex,
      observedAtIso: params.executeOptions?.observedAtIso,
      appTitle: params.executeOptions?.appTitle,
      appTagline: params.executeOptions?.appTagline,
    });
    const { verification, readiness } = this.verify({
      plan,
      execution,
      sourceFiles: params.sourceFiles,
      designSystemExport: params.planInput.designSystemExport,
      evidence: params.evidence,
    });
    return { plan, execution, verification, readiness };
  }
}
