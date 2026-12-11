import type { Diagnostic, Result, UnitAnswerPosition, UnitDiagnostic, UnitRequest } from "../diag/contract.js";
import type { BodyId, DefId, ModuleId, NodeId, NodeRef, Origin, SigId, SourceNodeRef, TyId } from "../ids/contract.js";
import type { BindingScope, BindingVector, NativeResultLocation, ReceiverAccess, Signature, SignatureRequest, SourceObjectField, TypeExpansionLimits, TypeInterner, TypePublicationStop, TypePublicationWork } from "../ir-types/contract.js";
import type { CheckedClassStaticField, CheckedPhase, CheckedSourceObjectFields, CheckedTypingCuts, Declaration, HirApplication, HirBindingViews, HirBody, HirCallableFamilyMember, HirCandidateList, HirModuleBinding, HirNode, ObjectDataProperty } from "../ir-hir/contract.js";
import type { DataflowLimits } from "../dataflow/contract.js";
import type { ApplicationSelection, NominalSelection, AtomicContribution, AuthoredExecutableOffers, CallOfferPressure, CaptureRow, CheckedConstruction, ClassHeritage, ClassHeritageRequest, ClassInterface, ClassInterfaceRequest, ConstraintSet, ConstructionOf, FinalVariable, InferenceGroup, InferredPartRequest, InferredPartType, MemberRuleAnswer, MemberRuleNeed, PlacedSignature, RecordedCheck, RuleTable, SignaturePlacement, Solution, SolvedConstraint, TypeProductionNeed, TypeProductionAnswer } from "../ir-infer/contract.js";
import type { ApplicationClosure, BoundMethodCallee, IteratorCallAnswer, IteratorCallsOf, IteratorResultAnswer, NativeMethodOf, ObjectFieldStorage, ReadyMemberSelection } from "../ir-infer/contract.js";
import type { Step } from "../step/contract.js";
import type {
  ClassSelectionSolvePause, ClassSelectionSolveRequest, ClosureSolvePause, DirectYieldChannels, IteratorSolvePause, IteratorSolveRequest, MemberSolvePause, OfferRequest, OfferSolvePause, SolveSuspension,
} from "./solve-pause.js";
export type { ClassSelectionSolveRequest, OfferRequest };

export interface InferenceLimits {
  readonly maximumVariablesPerGroup: number;
  readonly maximumAtomicContributionsPerGroup: number;
}

export interface StructuralTypingCuts {
  readonly syntax: (node: HirNode) => boolean;
  readonly body: (body: BodyId) => boolean;
  readonly declaration: (definition: DefId) => boolean;
  readonly parameterInitializer: (definition: DefId, index: number) => boolean;
}

export interface GroupDeps {
  readonly structuralCuts: StructuralTypingCuts;
  readonly hirBody: (body: BodyId) => HirBody;
  readonly itemOf: (definition: DefId) => Declaration<CheckedPhase>;
  readonly bindings: readonly (readonly HirModuleBinding[])[];
  readonly graph: DataflowLimits;
}

export interface InferenceInputs extends GroupDeps, HirBindingViews {
  readonly objectFieldStorage: (receiver: TyId, field: ObjectDataProperty<CheckedPhase>, unit: UnitRequest) => Result<ObjectFieldStorage<DefId>>;
  readonly cuts: CheckedTypingCuts;
  readonly bindingScopeOf: (definition: DefId) => BindingScope;
  readonly checkedNodeOf: (reference: SourceNodeRef) => HirNode | null;
  readonly callableFamilyOf: (definition: DefId) => HirCallableFamilyMember | null;
  readonly checkerDiagnosticsOf: (module: ModuleId) => readonly Diagnostic[];
  readonly types: TypeInterner;
  readonly typeWork: TypePublicationWork;
  readonly typeExpansion: TypeExpansionLimits;
  readonly limits: InferenceLimits;
}

export interface InferDeps<State> extends InferenceInputs {
  readonly checkedParentOf: (node: HirNode) => HirNode | null;
  readonly declaringMemberInstance: (receiver: TyId, declaring: DefId, origin: Origin, unit: UnitRequest) =>
    Result<TyId | { readonly kind: "protected"; readonly marker: DefId }>;
  readonly rules: RuleTable<State>;
  readonly nativeResultLocationOf: ((declaration: DefId) => NativeResultLocation | null) | null;
  readonly nativeNominalHoldingOf: (definition: DefId) => ReceiverAccess | null;
  readonly nativeFieldHoldingOf: ((field: DefId, receiver: DefId) => ReceiverAccess | null) | null;
  readonly isNativeProperty: ((declaration: DefId) => boolean | TypePublicationStop) | null;
  readonly sourceFields: (body: BodyId) => CheckedSourceObjectFields | null;
  readonly readySourceField: (occurrence: NodeRef) => SourceObjectField | null;
  readonly staticField: (occurrence: NodeRef) => CheckedClassStaticField | null;
  readonly readyStaticField: (occurrence: NodeRef) => CheckedClassStaticField | null;
}

export interface DeclaredSignatureRequest {
  readonly kind: "declaredSignatureOf";
  readonly request: SignatureRequest;
}

export type ConstraintsRequest =
  | DeclaredSignatureRequest
  | { readonly kind: "form-cut"; readonly definition: DefId; readonly at: NodeRef }
  | InferredPartRequest
  | TypeProductionNeed;

export type ConstraintsAnswer =
  | { readonly kind: "declaredSignatureOf"; readonly value: Signature }
  | InferredPartType
  | TypeProductionAnswer;

export type SolveRequest =
  | PlacementRequest
  | MemberRuleNeed
  | OfferRequest
  | IteratorSolveRequest
  | ClassSelectionSolveRequest;

type PlacementRequest = DeclaredSignatureRequest | { readonly kind: "placeSignature"; readonly placement: SignaturePlacement };
export type PlacementAnswer =
  | { readonly kind: "declaredSignatureOf"; readonly value: Signature }
  | { readonly kind: "placeSignature"; readonly value: PlacedSignature };

export type ClassSelectionSolveAnswer = { readonly kind: "construction-signature"; readonly request: SignatureRequest; readonly value: Signature }
  | { readonly kind: "heritageOf"; readonly request: ClassHeritageRequest; readonly value: ClassHeritage }
  | { readonly kind: "classInterfaceOf"; readonly request: ClassInterfaceRequest; readonly value: ClassInterface };

export type SolveAnswer = PlacementAnswer | MemberRuleAnswer | ClassSelectionSolveAnswer | IteratorCallAnswer | IteratorResultAnswer;

export interface ConstraintsPaused {
  readonly group: InferenceGroup;
  readonly requestBodies: readonly BodyId[];
  readonly eligibleCandidates: readonly DiscoveredCandidates[];
  readonly requests: readonly [ConstraintsRequest, ...ConstraintsRequest[]];
}

export interface AuthoredOfferDeps {
  readonly types: TypeInterner;
  readonly typeWork: TypePublicationWork;
  readonly bindingScopeOf: (definition: DefId) => BindingScope;
  readonly callableFamilyOf: (definition: DefId) => HirCallableFamilyMember | null;
  readonly itemOf: (definition: DefId) => HirNode;
  readonly structuralCuts: StructuralTypingCuts;
}

export interface ClassSelectionDeps extends AuthoredOfferDeps {
  readonly checkedNodeOf: (reference: SourceNodeRef) => HirNode | null;
  readonly checkerDiagnosticsOf: (module: ModuleId) => readonly Diagnostic[];
}

export type ReadClassSelection<Next> = (request: ClassSelectionSolveRequest, resume: (answer: ClassSelectionSolveAnswer) => Next) => Next;
export type CompleteNominalSelection = <Value, Next>(deps: ClassSelectionDeps, origin: Origin, unit: UnitRequest,
  caller: () => BindingVector | BindingScope, read: ReadClassSelection<Next>, finish: (result: Result<Value>) => Next, selection: NominalSelection<Value>) => Next;

export type SettleArguments<Next> = <Value>(selection: NominalSelection<Value>, finish: (value: Result<Value>) => Next) => Next;

export type SelectAuthoredOffer = <Value, Next>(
  deps: AuthoredOfferDeps, authored: AuthoredExecutableOffers, pressure: CallOfferPressure<Value>,
  occurrence: NodeRef, origin: Origin, unit: UnitRequest,
  read: (request: OfferRequest, resume: (answer: Signature) => Next) => Next,
  settle: SettleArguments<Next>,
  applicationOf: (value: Value) => ApplicationSelection, finish: (value: Result<Value>) => Next,
) => Next;

export interface DiscoveredCandidates {
  readonly lists: readonly HirCandidateList[];
  readonly selectedApplication: ((list: HirCandidateList) => HirApplication | undefined) | null;
  readonly authored: ((node: NodeId) => AuthoredExecutableOffers | null) | null;
}

export interface PlacementPaused {
  readonly kind: "placement";
  readonly unit: UnitRequest;
  readonly positions: readonly UnitAnswerPosition[];
  readonly emissions: readonly UnitDiagnostic[];
  readonly group: InferenceGroup;
  readonly constraints: GroupConstraints;
  readonly contributions: readonly AtomicContribution[];
  readonly variables: readonly FinalVariable[];
  readonly solved: readonly SolvedConstraint[];
  readonly checks: readonly RecordedCheck[];
  readonly captures: readonly (readonly CaptureRow[])[];
  readonly constructorCompletion: TyId | null;
  readonly suspended: readonly { readonly position: number; readonly source: HirBody; readonly original: SigId }[] | null;
  readonly requests: readonly [PlacementRequest, ...PlacementRequest[]];
  readonly requestBodies: readonly BodyId[];
  readonly readyPlacementOf: ((body: BodyId) => { readonly request: PlacementRequest; readonly answer: PlacementAnswer } | undefined) | null;
  readonly memberInventories: readonly ReadyMemberSelection[];
  readonly constructionOf: ConstructionOf;
  readonly nativeMethodOf: NativeMethodOf;
  readonly iteratorCallsOf: IteratorCallsOf;
}

export type InferPaused<State> = PlacementPaused | MemberSolvePause<MemberSolveContinuation<State>>
  | OfferSolvePause<SolveSuspension<InferDeps<State>, never, never, OfferSolveContinuation<State>>>
  | ClassSelectionSolvePause<SolveSuspension<InferDeps<State>, never, never, ClassSelectionSolveContinuation<State>>>
  | IteratorSolvePause<SolveSuspension<InferDeps<State>, never, never, IteratorSolveContinuation<State>>>
  | ClosureSolvePause<SolveSuspension<InferDeps<State>, never, never, ClosureSolveContinuation<State>>>;

export interface ClosureSolveContinuation<State> {
  readonly resume: (answer: PlacedSignature) => InferStep<GroupSolution, SolveRequest, InferPaused<State>>;
}

export interface IteratorSolveContinuation<State> {
  readonly resume: (answer: IteratorCallAnswer | IteratorResultAnswer | MemberRuleAnswer) => InferStep<GroupSolution, SolveRequest, InferPaused<State>>;
}

export interface ClassSelectionSolveContinuation<State> {
  readonly resume: (answer: ClassSelectionSolveAnswer) => InferStep<GroupSolution, SolveRequest, InferPaused<State>>;
}

export interface OfferSolveContinuation<State> {
  readonly resume: (signature: Signature) => InferStep<GroupSolution, SolveRequest, InferPaused<State>>;
}

export type MemberSolveContinuation<State> = SolveSuspension<InferDeps<State>, GroupConstraints, State>;

export type SelectionConstraintContext = {
  readonly occurrence: NodeRef;
  readonly origin: Origin;
} & ({ readonly kind: "member"; readonly method: BoundMethodCallee | null } | { readonly kind: "index" }
  | { readonly kind: "call"; readonly scope: BindingScope; readonly authored: AuthoredExecutableOffers | null }
  | ({ readonly kind: "construct"; readonly bindings: BindingVector } & CheckedConstruction)
  | ({ readonly kind: "yield" } & DirectYieldChannels)
  | { readonly kind: "await"; readonly node: Extract<HirNode, { readonly kind: "AwaitExpression" }>; readonly thrown: TyId }
  | { readonly kind: "construction"; readonly bindings: BindingVector } | { readonly kind: "iteration" } | { readonly kind: "closure" });

export interface GroupConstraints {
  readonly constraints: readonly ConstraintSet[];
  readonly outsideParts: readonly InferredPartType[];
  readonly selectionContexts: readonly SelectionConstraintContext[];
  readonly callbackInputsOf: ((body: BodyId) => ApplicationClosure | undefined) | null;
}

export interface GroupSolution {
  readonly positions: readonly UnitAnswerPosition[];
  readonly emissions: readonly UnitDiagnostic[];
  readonly solution: Solution;
  readonly contributions: readonly AtomicContribution[];
  readonly memberInventories: readonly ReadyMemberSelection[];
  readonly constructionOf: ConstructionOf;
  readonly nativeMethodOf: NativeMethodOf;
  readonly iteratorCallsOf: IteratorCallsOf;
  readonly completedPlacement: { readonly requests: readonly PlacementRequest[]; readonly answers: readonly PlacementAnswer[] };
}

export type InferStep<Value, Request, Paused> = Step<Result<Value>, Request, Paused, Diagnostic>;

export type GroupsOf = (
  deps: GroupDeps,
  bodies: readonly BodyId[],
) => Result<readonly InferenceGroup[]>;

export type ConstraintsOf = <State>(
  deps: InferDeps<State>,
  group: InferenceGroup,
) => InferStep<GroupConstraints, ConstraintsRequest, ConstraintsPaused>;

export type ResumeConstraintsOf = <State>(
  deps: InferDeps<State>,
  paused: ConstraintsPaused,
  answers: readonly ConstraintsAnswer[],
) => InferStep<GroupConstraints, ConstraintsRequest, ConstraintsPaused>;

export type SolveGroup = <State>(
  deps: InferDeps<State>,
  group: InferenceGroup,
  constraints: GroupConstraints,
  unit: UnitRequest,
) => InferStep<GroupSolution, SolveRequest, InferPaused<State>>;

export type ResumeSolveGroup = <State>(
  deps: InferDeps<State>,
  paused: InferPaused<State>,
  answers: readonly SolveAnswer[],
) => InferStep<GroupSolution, SolveRequest, InferPaused<State>>;
