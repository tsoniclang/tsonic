import type { Diagnostic, ErrorValue, UnitAnswerPosition, UnitDiagnostic, UnitRequest } from "../diag/contract.js";
import { throwInvariant } from "../diag/index.js";
import type { BodyId, DefId, NodeId, NodeRef, Origin } from "../ids/contract.js";
import type { AtomicContribution, AuthoredExecutableOffers, BoundMethodCallee, CheckedConstruction, ClassHeritageRequest, ClassInterfaceRequest, Constraint, ConstraintDecision, ConstraintSet, DefaultConstraint, FinalVariable, InferenceGroup,
  AppliedIteratorCall, ConstructionEvidence, InferenceValue, InferenceVariable, IteratorCallRequest, MemberDecision, MemberRuleNeed, PlacedSignature, ProtocolConstraint, ReadyIteratorCalls, RecordedCheck, SignaturePlacement, VariableBound } from "../ir-infer/contract.js";
import type { BindingScope, BindingVector, MemberInventory, SignatureRequest, TypeEvidence } from "../ir-types/contract.js";
import type { HirNode } from "../ir-hir/contract.js";

const authority: { readonly owner: "infer" } = { owner: "infer" };

export interface DirectYieldChannels {
  readonly yielded: TypeEvidence;
  readonly completion: TypeEvidence;
  readonly thrown: TypeEvidence;
}

export type Reached =
  | { readonly kind: "await"; readonly constraint: ProtocolConstraint; readonly origin: Origin; readonly thrown: TypeEvidence;
      readonly node: Extract<HirNode, { readonly kind: "AwaitExpression" }>; readonly evidence: readonly InferenceValue[] }
  | { readonly kind: "member"; readonly constraint: Extract<Constraint, { readonly kind: "member" }>;
      readonly evidence: readonly InferenceValue[]; readonly origin: Origin; readonly method: BoundMethodCallee | null }
  | { readonly kind: "index"; readonly constraint: Extract<Constraint, { readonly kind: "index" }>;
      readonly evidence: readonly InferenceValue[]; readonly origin: Origin }
  | { readonly kind: "op"; readonly constraint: Extract<Constraint, { readonly kind: "op" }>; readonly evidence: readonly InferenceValue[] }
  | { readonly kind: "eq"; readonly constraint: Extract<Constraint, { readonly kind: "eq" }>; readonly evidence: readonly InferenceValue[] }
  | { readonly kind: "call"; readonly constraint: Extract<Constraint, { readonly kind: "call" }>;
      readonly evidence: readonly InferenceValue[]; readonly origin: Origin; readonly scope: BindingScope;
      readonly authored: AuthoredExecutableOffers | null }
  | ({ readonly kind: "construct"; readonly constraint: Extract<Constraint, { readonly kind: "construct" }>;
      readonly evidence: readonly InferenceValue[]; readonly origin: Origin; readonly bindings: BindingVector } & CheckedConstruction)
  | { readonly kind: "construct-literal"; readonly constraint: Extract<Constraint, { readonly kind: "construct-literal" }>;
      readonly evidence: readonly InferenceValue[]; readonly origin: Origin; readonly bindings: BindingVector }
  | { readonly kind: "closure"; readonly constraint: Extract<Constraint, { readonly kind: "closure" }>;
      readonly evidence: readonly InferenceValue[]; readonly origin: Origin }
  | { readonly kind: "iteration"; readonly constraint: ProtocolConstraint; readonly origin: Origin; readonly evidence: readonly InferenceValue[] }
  | { readonly kind: "yield"; readonly constraint: ProtocolConstraint; readonly source: DirectYieldChannels & { readonly origin: Origin };
      readonly evidence: readonly InferenceValue[] }
  | { readonly kind: "default"; readonly constraint: DefaultConstraint; readonly evidence: readonly InferenceValue[] }
  | { readonly kind: "literal"; readonly constraint: Extract<Constraint, { readonly kind: "literal" }>; readonly evidence: readonly InferenceValue[] }
  | { readonly kind: "flow"; readonly constraint: Extract<Constraint, { readonly kind: "flow" }>; readonly evidence: readonly InferenceValue[] };

export interface FiledBound {
  readonly bound: VariableBound;
  readonly flow: { readonly set: ConstraintSet; readonly index: number } | null;
}

export interface Enumerated {
  readonly contribution: AtomicContribution;
  readonly index: number;
  readonly reached: Reached;
  readonly set: ConstraintSet;
}

export interface ReadyMemberInventory {
  readonly occurrence: NodeRef;
  readonly inventory: MemberInventory;
}

export interface StorageDependencies {
  readonly conditional: Map<number, number>;
  readonly targets: Set<number>;
  readonly componentOf: readonly number[];
  readonly successors: readonly (readonly number[])[];
  readonly unresolved: number[];
  readonly remaining: number[];
  readonly waiting: ReadonlyMap<number, Set<number>>;
  readonly defaultable: Set<number>;
  readonly reserve: (entries: number) => boolean;
}

export interface SolveFrame<Deps, Generated> {
  readonly deps: Deps;
  readonly group: InferenceGroup;
  readonly generated: Generated;
  readonly unit: UnitRequest;
  readonly owned: readonly InferenceVariable[];
  readonly defaults: ReadonlyMap<number, DefaultConstraint> | null;
  readonly enumerated: Enumerated[];
  readonly storage: StorageDependencies | null;
  readonly positions: UnitAnswerPosition[];
  readonly emissions: UnitDiagnostic[];
  readonly bounds: FiledBound[][];
  readonly decisions: Map<ConstraintSet["body"], Map<number, ConstraintDecision>>;
  readonly sourceErrors: Map<string, { readonly node: NodeRef; readonly errors: ErrorValue[] }>;
  readonly remainingBounds: number[];
  readonly remainingReads: number[];
  readonly readers: number[][];
  readonly contributionBounds: ReadonlySet<number>[];
  readonly ready: { readonly kind: "contribution" | "variable" | "storage-default"; readonly index: number }[];
  readonly variables: (FinalVariable | undefined)[];
  readonly checks: RecordedCheck[];
  readonly memberInventories: ReadyMemberInventory[];
  constructionEvidence: Map<BodyId, Map<NodeId, ConstructionEvidence>> | null;
  iteratorEvidence: Map<BodyId, Map<NodeId, ReadyIteratorCalls>> | null;
  nativeMethods: Map<BodyId, Map<NodeId, { readonly member: MemberDecision; placement: PlacedSignature | null }>> | null;
  closurePlacements: Map<BodyId, { readonly request: ClosurePlacementRequest;
    readonly answer: { readonly kind: "placeSignature"; readonly value: PlacedSignature } }> | null;
  diagnostics: Diagnostic[];
  work: number;
  completed: number;
}

type MemberNeeds = readonly [MemberRuleNeed, ...MemberRuleNeed[]];

export interface PendingMember<State> {
  readonly position: number;
  readonly index: number;
  readonly requests: MemberNeeds;
  readonly rule: State;
  readonly inventory: MemberInventory | null;
  readonly inheritedField?: BindingVector;
}

export interface MemberSolvePause<Suspension> {
  readonly kind: "member";
  readonly occurrence: NodeRef;
  readonly requests: MemberNeeds;
  readonly suspension: Suspension;
}

export type OfferRequest = { readonly kind: "declaredSignatureOf"; readonly request: SignatureRequest }
  | { readonly kind: "form-cut"; readonly definition: DefId; readonly at: NodeRef };

export interface OfferSolvePause<Suspension> {
  readonly kind: "offer";
  readonly occurrence: NodeRef;
  readonly requests: readonly [OfferRequest];
  readonly suspension: Suspension;
}

export type ClassSelectionSolveRequest = Extract<OfferRequest, { readonly kind: "form-cut" }>
  | { readonly kind: "heritageOf"; readonly request: ClassHeritageRequest }
  | { readonly kind: "classInterfaceOf"; readonly request: ClassInterfaceRequest }
  | { readonly kind: "construction-signature"; readonly request: SignatureRequest };

export interface ClassSelectionSolvePause<Suspension> {
  readonly kind: "class-selection";
  readonly occurrence: NodeRef;
  readonly requests: readonly [ClassSelectionSolveRequest];
  readonly suspension: Suspension;
}

export type IteratorSolveRequest =
  | { readonly kind: "iterator-call"; readonly request: IteratorCallRequest }
  | { readonly kind: "iterator-result"; readonly request: AppliedIteratorCall };

export interface IteratorSolvePause<Suspension> {
  readonly kind: "iteration";
  readonly occurrence: NodeRef;
  readonly requests: readonly [IteratorSolveRequest];
  readonly suspension: Suspension;
}

export interface ClosurePlacementRequest {
  readonly kind: "placeSignature";
  readonly placement: Extract<SignaturePlacement, { readonly kind: "callable-body" }>;
}

export interface ClosureSolvePause<Suspension> {
  readonly kind: "closure";
  readonly occurrence: NodeRef;
  readonly requests: readonly [ClosurePlacementRequest];
  readonly suspension: Suspension;
}

type SolveKind = "member" | "offer" | "class-selection" | "iteration" | "closure";

type PendingSolve<Deps, Generated, State, Offer> = { issued: object | null } & (
  { readonly kind: "member"; readonly frame: SolveFrame<Deps, Generated>; readonly pending: PendingMember<State> }
  | { readonly kind: Exclude<SolveKind, "member">; readonly deps: Deps; readonly continuation: Offer });

export class SolveSuspension<Deps, Generated, State, Offer = never> {
  readonly #state: PendingSolve<Deps, Generated, State, Offer>;

  private constructor(key: typeof authority, state: PendingSolve<Deps, Generated, State, Offer>) {
    if (key !== authority) badPause();
    this.#state = state;
  }

  static issue<Deps, Generated, State, Offer, Pause extends object>(key: typeof authority,
    state: PendingSolve<Deps, Generated, State, Offer>, wrap: (suspension: SolveSuspension<Deps, Generated, State, Offer>) => Pause): Pause {
    if (key !== authority) return badPause();
    const pause = wrap(new SolveSuspension(authority, state));
    state.issued = pause;
    return pause;
  }

  static take<Deps, Generated, State, Offer>(key: typeof authority, kind: SolveKind,
    suspension: SolveSuspension<Deps, Generated, State, Offer>, pause: object, deps: Deps): PendingSolve<Deps, Generated, State, Offer> {
    if (key !== authority) return badPause();
    if (typeof suspension !== "object" || suspension === null || !(#state in suspension))
      return badPause(kind);
    const state = suspension.#state;
    if (state.issued !== pause || state.kind !== kind || (state.kind === "member" ? state.frame.deps : state.deps) !== deps)
      return badPause(kind);
    state.issued = null;
    return state;
  }
}

export function issueMemberSolve<Deps, Generated, State>(frame: SolveFrame<Deps, Generated>, pending: PendingMember<State>,
  occurrence: NodeRef): MemberSolvePause<SolveSuspension<Deps, Generated, State>> {
  const state: PendingSolve<Deps, Generated, State, never> = { kind: "member", frame, pending, issued: null };
  return SolveSuspension.issue(authority, state,
    (suspension: SolveSuspension<Deps, Generated, State>) => ({ kind: "member", occurrence, requests: pending.requests, suspension }));
}

export function takeMemberSolve<Deps, Generated, State>(deps: Deps,
  pause: MemberSolvePause<SolveSuspension<Deps, Generated, State>>) {
  const state = SolveSuspension.take(authority, "member", pause.suspension, pause, deps);
  if (state.kind !== "member") return badPause("member");
  return state;
}

export function issueOfferSolve<Deps, Continuation>(deps: Deps, occurrence: NodeRef, request: OfferRequest,
  continuation: Continuation): OfferSolvePause<SolveSuspension<Deps, never, never, Continuation>> {
  const state: PendingSolve<Deps, never, never, Continuation> = { kind: "offer", deps, continuation, issued: null };
  return SolveSuspension.issue(authority, state,
    (suspension: SolveSuspension<Deps, never, never, Continuation>) => ({ kind: "offer", occurrence, requests: [request], suspension }));
}

export function takeOfferSolve<Deps, Continuation>(deps: Deps,
  pause: OfferSolvePause<SolveSuspension<Deps, never, never, Continuation>>): Continuation {
  const state = SolveSuspension.take(authority, "offer", pause.suspension, pause, deps);
  return state.kind === "offer" ? state.continuation : badPause("offer");
}

export function issueClassSelectionSolve<Deps, Continuation>(deps: Deps, occurrence: NodeRef, request: ClassSelectionSolveRequest,
  continuation: Continuation): ClassSelectionSolvePause<SolveSuspension<Deps, never, never, Continuation>> {
  const state: PendingSolve<Deps, never, never, Continuation> = { kind: "class-selection", deps, continuation, issued: null };
  return SolveSuspension.issue(authority, state,
    (suspension: SolveSuspension<Deps, never, never, Continuation>) => ({ kind: "class-selection", occurrence, requests: [request], suspension }));
}

export function takeClassSelectionSolve<Deps, Continuation>(deps: Deps,
  pause: ClassSelectionSolvePause<SolveSuspension<Deps, never, never, Continuation>>): Continuation {
  const state = SolveSuspension.take(authority, "class-selection", pause.suspension, pause, deps);
  return state.kind === "class-selection" ? state.continuation : badPause("class-selection");
}

export function issueIteratorSolve<Deps, Continuation>(deps: Deps, request: IteratorSolveRequest,
  continuation: Continuation): IteratorSolvePause<SolveSuspension<Deps, never, never, Continuation>> {
  const state: PendingSolve<Deps, never, never, Continuation> = { kind: "iteration", deps, continuation, issued: null };
  const occurrence = request.kind === "iterator-call" ? request.request.occurrence : request.request.call.selection.occurrence;
  return SolveSuspension.issue(authority, state,
    (suspension: SolveSuspension<Deps, never, never, Continuation>) =>
      ({ kind: "iteration", occurrence, requests: [request], suspension }));
}

export function takeIteratorSolve<Deps, Continuation>(deps: Deps,
  pause: IteratorSolvePause<SolveSuspension<Deps, never, never, Continuation>>): Continuation {
  const state = SolveSuspension.take(authority, "iteration", pause.suspension, pause, deps);
  return state.kind === "iteration" ? state.continuation : badPause("iteration");
}

export function issueClosureSolve<Deps, Continuation>(deps: Deps, occurrence: NodeRef, request: ClosurePlacementRequest,
  continuation: Continuation): ClosureSolvePause<SolveSuspension<Deps, never, never, Continuation>> {
  const state: PendingSolve<Deps, never, never, Continuation> = { kind: "closure", deps, continuation, issued: null };
  return SolveSuspension.issue(authority, state,
    (suspension: SolveSuspension<Deps, never, never, Continuation>) => ({ kind: "closure", occurrence, requests: [request], suspension }));
}

export function takeClosureSolve<Deps, Continuation>(deps: Deps,
  pause: ClosureSolvePause<SolveSuspension<Deps, never, never, Continuation>>): Continuation {
  const state = SolveSuspension.take(authority, "closure", pause.suspension, pause, deps);
  return state.kind === "closure" ? state.continuation : badPause("closure");
}

function badPause(kind?: SolveKind): never {
  return throwInvariant({ owner: "infer", query: null, origin: null,
    message: kind === undefined ? "ResumeSolveGroup: only the actual solve can issue a suspension."
      : kind === "member" ? "ResumeSolveGroup: resume the active member contribution once in its actual solve."
      : kind === "offer" ? "ResumeSolveGroup: resume the active authored offer once in its own solve."
      : kind === "class-selection" ? "ResumeSolveGroup: resume the active class selection once in its own solve."
      : kind === "iteration" ? "ResumeSolveGroup: resume the active iterator selection once in its own solve."
      : "ResumeSolveGroup: resume the active closure placement once in its own solve." });
}
