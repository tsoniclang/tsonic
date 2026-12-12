import type { CaptureModules, CaptureProgramModules, CreateCheckerExtensions, ExtensionReferencesOf, LowerModule, LowerModuleDefinitions,
  LowerModuleExports, OpenCheckedProgram } from "../front/contract.js";
import { captureModules, captureProgramModules, createCheckerExtensions, extensionReferencesOf, lowerModule, lowerModuleDefinitions,
  lowerModuleExports, openCheckedProgram } from "../front/index.js";
import type { ClassInterfaceOf, ClassifyCycle, DeclaredSignatureOf, DescribeDefinitions, DeclaringMemberInstance, EnumOf, ErrorSignature, HeritageOf, MembersOf, MemberTypeOf, PlaceSignature, ProduceType, ProjectIteratorResult, ProjectObjectFieldStorage, QualifyAccessorArm, QualifyIteratorCall,
  ResumeDeclaredSignatureOf, ResumeEnumOf, ResumeProduceType } from "../decls/contract.js";
import { classInterfaceOf, classifyCycle, declaringMemberInstance, declaredSignatureOf, describeDefinitions, enumOf, errorSignature, heritageOf, membersOf, memberTypeOf, placeSignature, produceType, projectIteratorResult, projectObjectFieldStorage, qualifyAccessorArm, qualifyIteratorCall,
  resumeDeclaredSignatureOf, resumeEnumOf, resumeProduceType } from "../decls/index.js";
import type { CreateRuleTable, DecideCaptureModes, TypePatternMatch } from "../rules/contract.js";
import { createRuleTable, decideCaptureModes, matchTypePattern } from "../rules/index.js";
import type { CompleteNominalSelection, ConstraintsOf, GroupsOf, ResumeConstraintsOf, ResumeSolveGroup, SelectAuthoredOffer, SolveGroup } from "../infer/contract.js";
import { completeNominalSelection, constraintsOf, groupsOf, resumeConstraintsOf, resumeSolveGroup, selectAuthoredOffer, solveGroup } from "../infer/index.js";
import type { AttachDefault, Elaborate, ElaborateSelectedCall, ElaborateSelectedConversion } from "../elaborate/contract.js";
import { attachDefault, elaborate, elaborateSelectedCall, elaborateSelectedConversion } from "../elaborate/index.js";
import type { LowerToMir } from "../lower-mir/contract.js";
import { lowerToMir } from "../lower-mir/index.js";
import type { Evaluate, ResumeEvaluate } from "../evaluate/contract.js";
import { evaluate, resumeEvaluate } from "../evaluate/index.js";
import type { LayoutOf, MaterializeMetadata, ObserveLayout, ResumeLayout } from "../metadata/contract.js";
import { layoutOf, materializeMetadata, observeLayout, resumeLayout } from "../metadata/index.js";
import type { AnalyzeStorageUse } from "../analyses/liveness/contract.js";
import { analyzeStorageUse } from "../analyses/liveness/index.js";
import type { AnalyzeBodyRound, ProveInitialization } from "../analyses/body/contract.js";
import { analyzeBodyRound, proveInitialization } from "../analyses/body/index.js";
import type { BindDeclaredSummary, ComponentsOf, ConvergeComponent, DependenciesOf } from "../summaries/contract.js";
import { bindDeclaredSummary, componentsOf, convergeComponent, dependenciesOf } from "../summaries/index.js";
import type { FormDiagnostics, IndexFormDiagnostics, SafetyDiagnostics } from "../validate/contract.js";
import { formDiagnostics, indexFormDiagnostics, safetyDiagnostics } from "../validate/index.js";

/**
 * What Pipeline wires: its run-time connections to the components. One member per public operation of a
 * component, typed by that component's own contract function type. Pipeline's composition reaches a component
 * through this record and nothing else; the architecture inspection reports a public operation that is not a
 * member, and a member with no operation behind it.
 *
 * The record holds the operations that exist. It grows by one member with each operation a component makes public.
 */
export interface PipelineWiring {
  readonly front: FrontWiring;
  readonly decls: DeclsWiring;
  readonly rules: { readonly createRuleTable: CreateRuleTable; readonly decideCaptureModes: DecideCaptureModes;
    readonly matchTypePattern: TypePatternMatch };
  readonly infer: { readonly completeNominalSelection: CompleteNominalSelection; readonly constraintsOf: ConstraintsOf; readonly groupsOf: GroupsOf; readonly resumeConstraintsOf: ResumeConstraintsOf;
    readonly resumeSolveGroup: ResumeSolveGroup; readonly selectAuthoredOffer: SelectAuthoredOffer; readonly solveGroup: SolveGroup };
  readonly elaborate: { readonly attachDefault: AttachDefault; readonly elaborate: Elaborate;
    readonly elaborateSelectedCall: ElaborateSelectedCall; readonly elaborateSelectedConversion: ElaborateSelectedConversion };
  readonly lowerMir: { readonly lowerToMir: LowerToMir };
  readonly evaluate: { readonly evaluate: Evaluate; readonly resumeEvaluate: ResumeEvaluate };
  readonly metadata: { readonly layoutOf: LayoutOf; readonly resumeLayout: ResumeLayout; readonly materializeMetadata: MaterializeMetadata;
    readonly observeLayout: ObserveLayout };
  readonly liveness: { readonly analyzeStorageUse: AnalyzeStorageUse };
  readonly bodyAnalysis: { readonly analyzeBodyRound: AnalyzeBodyRound; readonly proveInitialization: ProveInitialization };
  readonly summaries: { readonly bindDeclaredSummary: BindDeclaredSummary; readonly componentsOf: ComponentsOf;
    readonly dependenciesOf: DependenciesOf; readonly convergeComponent: ConvergeComponent };
  readonly validate: { readonly indexFormDiagnostics: IndexFormDiagnostics; readonly formDiagnostics: FormDiagnostics; readonly safetyDiagnostics: SafetyDiagnostics };
}

export interface DeclsWiring {
  readonly classifyCycle: ClassifyCycle;
  readonly describeDefinitions: DescribeDefinitions;
  readonly declaredSignatureOf: DeclaredSignatureOf;
  readonly resumeDeclaredSignatureOf: ResumeDeclaredSignatureOf;
  readonly errorSignature: ErrorSignature;
  readonly placeSignature: PlaceSignature;
  readonly membersOf: MembersOf;
  readonly memberTypeOf: MemberTypeOf;
  readonly declaringMemberInstance: DeclaringMemberInstance;
  readonly projectObjectFieldStorage: ProjectObjectFieldStorage;
  readonly qualifyAccessorArm: QualifyAccessorArm;
  readonly qualifyIteratorCall: QualifyIteratorCall;
  readonly projectIteratorResult: ProjectIteratorResult;
  readonly heritageOf: HeritageOf;
  readonly classInterfaceOf: ClassInterfaceOf;
  readonly produceType: ProduceType;
  readonly resumeProduceType: ResumeProduceType;
  readonly enumOf: EnumOf;
  readonly resumeEnumOf: ResumeEnumOf;
}

export interface FrontWiring {
  readonly createCheckerExtensions: CreateCheckerExtensions;
  readonly extensionReferencesOf: ExtensionReferencesOf;
  readonly openCheckedProgram: OpenCheckedProgram;
  readonly captureProgramModules: CaptureProgramModules;
  readonly captureModules: CaptureModules;
  readonly lowerModuleDefinitions: LowerModuleDefinitions;
  readonly lowerModuleExports: LowerModuleExports;
  readonly lowerModule: LowerModule;
}

/** The one wiring of the Host: each member is the component's own public operation. */
export const pipelineWiring: PipelineWiring = {
  front: { createCheckerExtensions, extensionReferencesOf, openCheckedProgram, captureProgramModules, captureModules, lowerModuleDefinitions,
    lowerModuleExports, lowerModule },
  decls: { classifyCycle, describeDefinitions, declaredSignatureOf, resumeDeclaredSignatureOf, errorSignature, placeSignature, membersOf, memberTypeOf,
    qualifyAccessorArm, qualifyIteratorCall, projectIteratorResult, declaringMemberInstance, projectObjectFieldStorage, heritageOf, classInterfaceOf, produceType, resumeProduceType, enumOf, resumeEnumOf },
  rules: { createRuleTable, decideCaptureModes, matchTypePattern },
  infer: { completeNominalSelection, constraintsOf, groupsOf, resumeConstraintsOf, resumeSolveGroup, selectAuthoredOffer, solveGroup },
  elaborate: { attachDefault, elaborate, elaborateSelectedCall, elaborateSelectedConversion },
  lowerMir: { lowerToMir },
  evaluate: { evaluate, resumeEvaluate },
  metadata: { layoutOf, resumeLayout, materializeMetadata, observeLayout },
  liveness: { analyzeStorageUse },
  bodyAnalysis: { analyzeBodyRound, proveInitialization },
  summaries: { bindDeclaredSummary, componentsOf, dependenciesOf, convergeComponent },
  validate: { formDiagnostics, indexFormDiagnostics, safetyDiagnostics },
};
