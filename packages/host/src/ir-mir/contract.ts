import type { InvariantFailure, TextParseResult, Violation } from "../diag/contract.js";
import type {
  BlockId,
  BodyId,
  ConstId,
  DefId,
  ItemNodeRef,
  LocalId,
  LocalRef,
  NodeRef,
  Origin,
  PlaceId,
  TyId,
} from "../ids/contract.js";
import type {
  ArtifactBindings, BindingVector, BodyEntrySelection, BodyInstance, ClassDispatchRole, ConstantReference, IteratorExecutionRole, LiteralValue, PassingMode, PlacePassingMode, SelectedNativeFacts, TypeTable,
} from "../ir-types/contract.js";
import type { InferenceDeclaration, IteratorCallDecision, LogicalCapture, NativeArrayPlan } from "../ir-infer/contract.js";
import type { HirCallableEndpoint } from "../ir-hir/contract.js";
import type { MemberSelection, ResolvedCallee, TirAccessorApplication, TirBody, TirIndirectCallee, TirVirtualCallee, TypedOperation } from "../ir-tir/contract.js";
import type { FailureKind } from "../ir-infer/contract.js";

export type MirInvocationFailureOf = (selected: TypedOperation) => FailureKind | null;

export interface MirSite {
  readonly origin: Origin;
  readonly tir: NodeRef;
}

export type MirLocalRole =
  | { readonly kind: "receiver" }
  | { readonly kind: "parameter"; readonly index: number }
  | { readonly kind: "capture"; readonly index: number }
  | { readonly kind: "user" | "temporary" | "return" | "exception" | "completion" };

// A formal-backed receiver or parameter names the source local of its actual formal. A class receiver is an
// incoming object reference, qualified by the body's classReceiver and not by an invented source local or formal.
// Whether a local is the body's own slot or the caller's storage is read from its selected mode (graph laws 3 and 8).
export type MirLocalStorageMode = "local" | PassingMode | LogicalCapture | null;
export interface MirLocal {
  readonly id: LocalId;
  readonly storage: TyId;
  readonly role: MirLocalRole;
  readonly mode: MirLocalStorageMode;
  readonly source: LocalRef | null;
  readonly origin: Origin;
}

export interface MirConstant {
  readonly id: ConstId;
  readonly type: TyId;
  readonly value: MirConstantValue;
}

export type MirConstantValue =
  | { readonly kind: "literal"; readonly value: LiteralValue }
  | { readonly kind: "definition"; readonly definition: DefId; readonly bindings: ArtifactBindings }
  | { readonly kind: "metadata"; readonly definition: DefId; readonly bindings: ArtifactBindings }
  | { readonly kind: "observation"; readonly at: NodeRef }
  | { readonly kind: "constant"; readonly reference: ConstantReference };

export type MirOperand =
  | { readonly kind: "place"; readonly place: PlaceId }
  | { readonly kind: "constant"; readonly constant: ConstId };

export type MirProjection =
  | { readonly kind: "field"; readonly member: MemberSelection }
  | { readonly kind: "initialization-field"; readonly field: ItemNodeRef; readonly placement: number | "formal" }
  | { readonly kind: "index"; readonly operand: MirOperand }
  | { readonly kind: "element"; readonly index: number }
  | { readonly kind: "deref" }
  | { readonly kind: "capture"; readonly index: number }
  | { readonly kind: "refined" };

// A checked place and where it may be used (graph law 3).
//
// A `checked` base is a view of its parent that may be used only where its check is known to have succeeded. A use
// is any occurrence, in a statement or a terminator, of the place or of a place based on it. Success of the check
// makes the place available; it says nothing about whether its contents are initialised.
//
// The check is a terminator. Availability begins at the block the check continues to (`next`) and is established by
// reading forwards along a chain of blocks:
//   - A block passes what is available at its end to the block its terminator continues to (the target of `goto`;
//     the `next` of `check`, `call` and `invoke`; the `resume` of `await`, `yield` and `delegate`) when that block
//     has exactly one incoming edge and is not an entry.
//   - Every other block starts with no mutable place available. Of the stable places it starts with those that
//     are available on every one of its incoming edges, each edge carrying what holds at its source: a `switch`
//     edge and a failure or suspension-return edge what holds before the terminator's effect, the continuing edge
//     what holds after it. The same fact is the same checked place record; facts are never joined, never inferred,
//     and never equated by their node. An entry is an incoming route that carries nothing. So is an edge whose
//     source has not been read when the block is read: blocks are read in reverse postorder of the control edges,
//     so that is a loop's back edge, and a loop header starts with nothing.
//   - A checked place is stable when it is the `refined` view of a local's own cell, that cell is written once (never,
//     for a local present on entry) and the local is not handed out (no address taken, no hand-over by place in a
//     writing mode, no capture). The local of a parameter or of the receiver that is not passed by value or moved is the
//     caller's storage, used with no dereference: it is handed out from entry and written by other code, so a
//     refinement of its contents is not stable and it is not an index; an index held in such a parameter is first
//     copied into a local written once. A direct local of `fixed-array` type names its fixed storage even when the
//     caller lends that storage: writing its contents cannot resize it or replace its address. An index checked at
//     that direct location is stable when the index is a constant or a private saved value. For other selected
//     fixed-extent views, stability requires body-owned, unexposed receiver and index cells and no enclosing mutable check.
//     The actual parent place's type supplies the extent; there is no second extent decision. Every other checked place is mutable.
//   - Mutable availability ends at a `call`, `await`, `yield` or `delegate`, and at an `invoke` whose decision says
//     it writes existing storage; at a value written into a
//     place that is not a local's own cell, or into the cell of a local that is handed out; and at a value written into
//     the cell of, or a storage marker of, a local that an available place is rooted at or indexed by.
//   - Stable availability ends only at a value written into the cell of, or a storage marker of, any receiver or index local it depends on.
//   - The destination of a terminator is used after the terminator's own effect.
//   - A checked place, or a place under one, is never the destination of a terminator: not of a result, not of an
//     exception, not of the value a suspension returns with.
// Cost of establishing this for one body. Each block and record is read once. The stable places available at a
// point are a prefix of a list that is only appended to; an edge hands on that prefix without copying it, and a
// block whose incoming edges all bring prefixes of one list reads through the shortest. Work beyond the record
// count arises in two places: where the incoming edges bring different lists, each place on each of them is
// counted once; and where a block must add to a list it does not end, or read a list whose places were made
// available again elsewhere since, the prefix is copied. The worst case is the number of edges not continued
// along times the number of stable checked places, which is quadratic when both grow with the body. That work is
// charged to the body's one account (`MirVerificationLimits.maximumWork`): one unit for each place counted or
// copied and for each incoming edge of a block not continued into. Making a place available stamps the locals
// its index chain depends on; index chains share their prefixes, a chain node already stamped in the current stable or mutable
// span ends the walk, and one unit is charged for each chain node stamped again in a later span of that kind. Lists are kept only until the block they were
// handed to has been read.
// A second check of the same place makes it available again. All checked places of one node have one parent and one
// index: a later check re-resolves the place the first check resolved, through the same saved receiver and index.
//
// Where a view is checked, and its receiver (graph laws 1 and 4). The graph selects neither; it agrees with the
// decision of the view. That decision is the member decision a `field` carries; for a `refined` view the narrowing
// of its node; for every other view the access its node selected, when the node selected one. A view is `checked`
// exactly where its decision requires a check: a required check is never absent, and none is added. A receiver that
// the decision says is reached by reference is the parent of the view, and it is a value captured once: a local's
// own cell, written once (never, for a local present on entry) and not handed out.
export type MirPlaceBase =
  | { readonly kind: "local"; readonly local: LocalId }
  | { readonly kind: "static"; readonly definition: DefId }
  | { readonly kind: "place"; readonly place: PlaceId; readonly projection: MirProjection; readonly tir: NodeRef }
  | { readonly kind: "checked"; readonly place: PlaceId; readonly projection: MirProjection; readonly tir: NodeRef };

export interface MirPlace {
  readonly id: PlaceId;
  readonly base: MirPlaceBase;
  readonly storage: TyId;
  readonly origin: Origin;
}

export interface MirAggregateField {
  readonly member: MemberSelection;
  readonly value: MirOperand;
}

export type MirAggregate =
  | { readonly kind: "array" | "tuple" | "fixed-array"; readonly elements: readonly MirOperand[] }
  | { readonly kind: "object" | "record"; readonly fields: readonly MirAggregateField[] };

export interface MirClosureCapture {
  readonly local: LocalRef;
  readonly place: PlaceId;
  readonly capture: LogicalCapture | null;
}

export type MirRvalue =
  | { readonly kind: "use"; readonly operand: MirOperand }
  | { readonly kind: "unary"; readonly operation: TypedOperation; readonly operand: MirOperand }
  | { readonly kind: "binary"; readonly operation: TypedOperation; readonly left: MirOperand; readonly right: MirOperand }
  | { readonly kind: "convert"; readonly operation: TypedOperation; readonly operand: MirOperand; readonly to: TyId }
  | { readonly kind: "aggregate"; readonly type: TyId; readonly aggregate: MirAggregate }
  | { readonly kind: "address-of"; readonly place: PlaceId; readonly type: TyId }
  | { readonly kind: "closure"; readonly instance: BodyInstance; readonly captures: readonly MirClosureCapture[] };

// The step of a protocol of the record's node that the record performs: `protocol` is the position of the protocol
// among the node's protocols, `step` the position of the step in it. The result of a `done` step is delivered into
// a local's own place that nothing else writes; the completion branch is the `switch` on that local.
export interface MirStepRef {
  readonly protocol: number;
  readonly step: number;
}

// What a statement executes (graph law 2). The decision of an operation says whether it is pure. A statement
// executes only a pure operation: a `unary`, `binary` or `convert` value carries its decision, and an `aggregate`
// executes the construction its node selected. An operation whose decision is an invocation is an `invoke`
// terminator, and a pure operation is never one.
// Storage markers (graph law 8). A marker has one meaning: the lifetime of a slot the body owns. `storage-live`
// begins an empty slot, ending a present one first; `storage-dead` ends it. A local present on entry (a parameter,
// the receiver, a capture) carries no begin marker. A local that is storage the body does not own carries no marker
// at all, begin or end: the local of a parameter or of the receiver that is not passed by value or moved, and a
// captured location. Such a local is the caller's storage; when the body's access to it ends is not a fact of this
// record. The slot of a parameter passed by value or moved is the body's own and may end. A captured location is
// found by the typed body's capture row (`captured-location`); a captured value is the body's own slot. A capture row
// is null only in the parametric template of a body whose creator saved the closure rule; there its local states no
// mode, counts as handed out for graph law 3, and its markers are not judged; in a ready instance a null row is a
// `capture-location-exact` finding.
//
// Storage liveness (`storage-live-before-use`): a record uses a local only where its storage is live on every path
// from an entry. It is established by one forward fixed point over sets of live locals. A set is a tree of 32-local
// words, with one object for each contents within a body's verification; a body of L locals has sets of
// 1 + ceil(log2(L / 32)) levels (one level for L <= 32). Charged to the body's one account
// (`MirVerificationLimits.maximumWork`): one unit for each set node entered by a marker's change (the building of the
// entry set from the locals present on entry included), by a meet of two different sets, and by the lookup of a use
// that depends on its block's start (one lookup for each local in each block); one unit for each block of a sweep
// after the first; one unit for each outgoing edge of a block that is read again; one unit for each node of the empty
// set of the body's width, charged before it is made. The locals each place reaches are found once per verification:
// one unit for each place visited, one for each root local of a place on a local, one for each node where a union of
// two different place sets differs; at a use, one unit for each node entered and one for each local visited when an
// operand's set is enumerated.
export type MirStatement = MirSite & (
  | { readonly kind: "assign"; readonly place: PlaceId; readonly value: MirRvalue; readonly step: MirStepRef | null }
  | { readonly kind: "array-element"; readonly start: BlockId; readonly part: number; readonly operand: MirOperand }
  | { readonly kind: "array-range"; readonly start: BlockId; readonly part: number }
  | { readonly kind: "array-finish"; readonly start: BlockId }
  | { readonly kind: "storage-live"; readonly local: LocalId }
  | { readonly kind: "storage-dead"; readonly local: LocalId }
);

// How a control point fails (graph law 1). An `invoke` fails as the decision of its operation says: `none` when it
// cannot fail, `abort` when it ends the process, `handler` or `escape` when it unwinds. A `check` fails as the
// decision of its checked place says, with `abort` or with `handler` or `escape`, and never with `none`. A `call`,
// `await`, `yield`, `delegate` and `throw` unwind.
export type MirUnwind =
  | { readonly kind: "handler"; readonly exception: PlaceId | null; readonly target: BlockId }
  | { readonly kind: "carry"; readonly target: BlockId }
  | { readonly kind: "escape" }
  | { readonly kind: "abort" }
  | { readonly kind: "none" };

export interface MirSuspensionReturn {
  readonly destination: PlaceId;
  readonly target: BlockId;
}

export type MirCleanupTransfer = "control" | "unwind";

export interface MirSwitchTarget {
  readonly constant: ConstId;
  readonly target: BlockId;
}

export type MirCallArgument =
  | { readonly kind: "value"; readonly passing: "by-value" | "move"; readonly operand: MirOperand }
  | { readonly kind: "place"; readonly passing: PlacePassingMode; readonly place: PlaceId }
  | { readonly kind: "omitted" };

export interface MirAccessorCallee {
  readonly kind: "accessor";
  readonly role: "getter" | "setter";
  readonly endpoint: HirCallableEndpoint;
  readonly application: TirAccessorApplication;
}

export type MirCallee =
  | { readonly kind: "direct"; readonly resolution: ResolvedCallee }
  | { readonly kind: "indirect"; readonly operand: MirOperand; readonly resolution: TirIndirectCallee }
  | { readonly kind: "virtual"; readonly slot: TirVirtualCallee }
  | MirAccessorCallee
  | { readonly kind: "iterator"; readonly role: IteratorExecutionRole; readonly selection: IteratorCallDecision }
  | { readonly kind: "construction"; readonly placement: number; readonly execution: BodyEntrySelection }
  | { readonly kind: "body"; readonly instance: BodyInstance; readonly captures: readonly MirClosureCapture[] };

export type MirDispatchRoleOf = (callee: MirCallee) => ClassDispatchRole | IteratorExecutionRole | null;

// Execution events and the record that stands for each (graph law 5). An event belongs to its actual subject, edge
// or protocol step, and has one representation:
//   creation of a handle             the `call` that creates it. The handle is the value delivered to the destination
//                                    of that call: two executions of one creating call create two handles.
//   activation of an execution       the entry of the activated body in its own graph (`MirBody.entries`), entered
//                                    once for each handle. The creating call names the body instance it connects to
//                                    and, through its callee decision, the selected mode: at creation the call enters
//                                    that entry; otherwise the first drive of the handle does. A later drive or a
//                                    resumption does not enter it again, and no record of the caller stands for the
//                                    activation.
//   suspension                       `await`, `yield`, `delegate`
//   resumption                       the `resume` edge of that terminator
//   exit by return                   `return`
//   exit by unwind                   a failure arm `escape`
//   exit by the consumer finishing   the `return` edge of `yield` or `delegate`
//   completion of a handle           for an iteration, the completion branch: the `switch` that names the `done` step;
//                                    for an awaited handle, the resume or unwind edge of its `await`. An await of one
//                                    handle states nothing about another.
// No occurrence has two records: effects by law 9, steps and the one completion branch of a step by law 6, entries by law 7.
export type MirTerminator = MirSite & (
  | { readonly kind: "goto"; readonly target: BlockId }
  | { readonly kind: "switch"; readonly operand: MirOperand;
      readonly targets: readonly MirSwitchTarget[]; readonly otherwise: BlockId; readonly step: MirStepRef | null }
  | { readonly kind: "check"; readonly place: PlaceId; readonly next: BlockId; readonly unwind: MirUnwind }
  | { readonly kind: "indexed-test"; readonly place: PlaceId; readonly next: BlockId; readonly done: BlockId }
  | { readonly kind: "call"; readonly callee: MirCallee; readonly receiver: MirOperand | null;
      readonly arguments: readonly MirCallArgument[]; readonly destination: PlaceId | null;
      readonly next: BlockId; readonly unwind: MirUnwind; readonly step: MirStepRef | null }
  | { readonly kind: "invoke"; readonly operation: TypedOperation; readonly operands: readonly MirOperand[];
      readonly destination: PlaceId | null; readonly next: BlockId; readonly unwind: MirUnwind; readonly step: MirStepRef | null }
  | { readonly kind: "class-allocate"; readonly destination: PlaceId; readonly next: BlockId; readonly unwind: MirUnwind }
  | { readonly kind: "array-start"; readonly place: PlaceId; readonly range: MirOperand | null;
      readonly next: BlockId; readonly extentFailure: MirUnwind; readonly allocationFailure: MirUnwind }
  | { readonly kind: "await"; readonly operand: MirOperand; readonly destination: PlaceId;
      readonly resume: BlockId; readonly unwind: MirUnwind; readonly step: MirStepRef | null }
  | { readonly kind: "yield"; readonly operand: MirOperand | null; readonly destination: PlaceId;
      readonly resume: BlockId; readonly return: MirSuspensionReturn; readonly unwind: MirUnwind; readonly step: MirStepRef | null }
  | { readonly kind: "delegate"; readonly iterator: MirOperand; readonly destination: PlaceId;
      readonly resume: BlockId; readonly return: MirSuspensionReturn; readonly unwind: MirUnwind; readonly step: MirStepRef | null }
  | { readonly kind: "throw"; readonly operand: MirOperand; readonly unwind: MirUnwind }
  | { readonly kind: "cleanup-enter"; readonly entry: BlockId; readonly continuation: BlockId; readonly transfer: MirCleanupTransfer }
  | { readonly kind: "cleanup-resume"; readonly entry: BlockId }
  | { readonly kind: "cleanup-discard"; readonly entry: BlockId; readonly target: BlockId }
  | { readonly kind: "unwind-propagate"; readonly unwind: MirUnwind }
  | { readonly kind: "return"; readonly value: MirOperand | null }
  | { readonly kind: "unreachable" }
);

export type MirControlEdgeKind = "normal" | "unwind" | "carry" | "resume" | "suspension-return";

export type MirCleanupTerminator = Extract<MirTerminator, {
  readonly kind: "cleanup-enter" | "cleanup-resume" | "cleanup-discard";
}>;

export interface MirPendingCompletion<Signal> {
  readonly entry: BlockId;
  readonly continuation: BlockId;
  readonly failure: Signal | null;
  readonly outer: MirPendingCompletion<Signal> | null;
}

export interface MirCompletionState<Signal> {
  readonly active: MirPendingCompletion<Signal> | null;
  readonly carried: Signal | null;
}

export type TransferMirCompletion = <Signal>(terminator: MirCleanupTerminator, state: MirCompletionState<Signal>) =>
  | { readonly kind: "next"; readonly target: BlockId; readonly state: MirCompletionState<Signal> }
  | { readonly kind: "failure"; readonly reason: "entry-transfer" | "active-entry" | "carried-on-resume" };

export interface MirFixedControlEdge {
  readonly kind: MirControlEdgeKind;
  readonly target: BlockId;
  readonly destination: PlaceId | null;
}

export interface MirExecutionEdge extends MirFixedControlEdge {
  readonly point: number;
}

export interface MirExecutionPoint {
  readonly id: number;
  readonly block: MirBlock;
  readonly edges: readonly MirExecutionEdge[];
}

export type MirCompletionFault = "entry-transfer" | "active-entry" | "carried-on-resume" | "duplicate-active-entry"
  | "carried-propagation" | "pending-exit" | "ambiguous-successor" | "position-resolves";

export type PrepareMirExecutionGraph = <Stop>(body: MirBody, roots: readonly BlockId[],
  controls: (block: BlockId) => readonly MirFixedControlEdge[], admit: (work: number, records: number) => Stop | null) =>
  | { readonly kind: "complete"; readonly points: readonly MirExecutionPoint[]; readonly roots: readonly number[] }
  | { readonly kind: "invalid"; readonly block: BlockId; readonly reason: MirCompletionFault }
  | { readonly kind: "resource-stop"; readonly stop: Stop };

export type MirControlProjection<Stop> = { readonly admit: (kind: MirControlEdgeKind) => Stop | null } & (
  | { readonly kind: "targets"; readonly visit: (target: BlockId) => Stop | null }
  | { readonly kind: "topology"; readonly visit: (kind: MirControlEdgeKind, target: BlockId) => Stop | null }
  | { readonly kind: "edges"; readonly visit: (kind: MirControlEdgeKind, target: BlockId, destination: PlaceId | null) => Stop | null }
);

export type VisitMirControlEdges = <Stop extends object>(terminator: MirTerminator, projection: MirControlProjection<Stop>) => Stop | null;
export interface MirStorageExposureVisitor<Stop> {
  readonly admit: () => Stop | null;
  readonly address: (place: PlaceId) => Stop | null;
  readonly capture: (capture: MirClosureCapture, block: MirBlock, placed: Extract<MirTerminator, { readonly kind: "call" }> | null) => Stop | null;
}
export type VisitMirStorageExposures = <Stop>(body: MirBody, visitor: MirStorageExposureVisitor<Stop>) => Stop | null;
export type HasMirValueReadAt = <Stop extends object>(body: MirBody, block: BlockId, statement: number | null, place: PlaceId,
  admit: () => Stop | null) => { readonly kind: "complete"; readonly value: boolean } | Stop;
export type IsMirCompletionControl = (terminator: MirTerminator) => boolean;

export interface MirBlock extends MirSite {
  readonly id: BlockId;
  readonly statements: readonly MirStatement[];
  readonly terminator: MirTerminator;
}

export interface MirEntry {
  readonly provided: number;
  readonly block: BlockId;
}

export interface MirBody {
  readonly body: BodyId;
  readonly bindings: ArtifactBindings;
  readonly entries: readonly MirEntry[];
  readonly locals: readonly MirLocal[];
  readonly constants: readonly MirConstant[];
  readonly places: readonly MirPlace[];
  readonly blocks: readonly MirBlock[];
  readonly result: TyId;
}

export type MirRule =
  | "body-owner"
  | "cross-owner-qualified"
  | "local-id-dense"
  | "constant-id-dense"
  | "constant-unique"
  | "place-id-dense"
  | "block-id-dense"
  | "entry-block-zero"
  | "type-resolves"
  | "type-closed"
  | "bindings-complete"
  | "origin-valid"
  | "tir-node-resolves"
  | "observation-source-exact"
  | "place-root-resolves"
  | "place-parent-precedes"
  | "definition-resolves"
  | "projection-valid"
  | "projection-type"
  | "operand-resolves"
  | "constant-type"
  | "metadata-constant-not-materialised"
  | "assignment-type"
  | "array-initialization-exact"
  | "static-read-exact" | "static-write-exact"
  | "operation-selected"
  | "edge-target-resolves"
  | "cleanup-control-exact"
  | "switch-target-unique"
  | "call-receiver-exact"
  | "body-receiver-exact"
  | "parameter-source-exact"
  | "call-arguments-total"
  | "argument-passing-exact"
  | "call-destination-type"
  | "accessor-path-exact"
  | "exception-destination-type"
  | "completion-selector-total"
  | "storage-live-before-use"
  | "capture-location-exact"
  | "constants-order"
  | "switch-targets-order"
  | "failure-kind-exact"
  | "check-place-exact"
  | "check-place-single"
  | "checked-place-available"
  | "checked-place-destination"
  | "suspension-admitted"
  | "refined-under-check"
  | "statement-pure"
  | "index-operand-stable"
  | "receiver-stable"
  | "protocol-step-exact"
  | "completion-branch-canonical"
  | "entries-exact"
  | "omission-admitted"
  | "storage-marker-exact"
  | "local-storage-exact"
  | "effect-site-unique";

export type MirViolationSite =
  | { readonly kind: "body"; readonly body: BodyId }
  | { readonly kind: "local"; readonly body: BodyId; readonly local: LocalId }
  | { readonly kind: "constant"; readonly body: BodyId; readonly constant: ConstId }
  | { readonly kind: "place"; readonly body: BodyId; readonly place: PlaceId }
  | { readonly kind: "block"; readonly body: BodyId; readonly block: BlockId }
  | { readonly kind: "instruction"; readonly body: BodyId; readonly block: BlockId; readonly statement: number | null };

// The canonical key of a constant. A body's constants are unique by this key and listed in its order; a producer
// emits constants in the order the verifier requires by using this one function. Null when the constant's bindings
// are not complete.
export type ConstantKeyOfMir = (type: TyId, value: MirConstantValue) => string | null;
export interface MirCopyRefusal<Stop extends object> {
  readonly kind: "refused";
  readonly stop: Stop;
}
export type MirCopyResult<Value, Failure> =
  { readonly kind: "copied"; readonly value: Value } | Failure;
export type MirCopyRecord<Stop extends object, Failure extends MirCopyRefusal<Stop>> =
  <Value>(fields: number, build: () => MirCopyResult<Value, Failure>) => MirCopyResult<Value, Failure>;
export interface MirConstantKeyWork<Stop extends object, Failure extends MirCopyRefusal<Stop>> {
  readonly work: (count: number) => Failure | null;
  readonly record: MirCopyRecord<Stop, Failure>;
  readonly bindings: (bindings: BindingVector) => MirCopyResult<BindingVector, Failure>;
  readonly artifact: (bindings: ArtifactBindings) => Failure | null;
}
export interface MirConstantKeyImage {
  readonly type: TyId;
  readonly value: MirConstantValue;
  readonly key: string | null;
}
export type ProjectMirConstantKey = <Stop extends object, Failure extends MirCopyRefusal<Stop>>(
  type: () => TyId, read: () => MirConstantValue, admission: MirConstantKeyWork<Stop, Failure>,
) => MirCopyResult<MirConstantKeyImage, Failure>;
export interface MirKeyedConstant extends MirConstant {
  readonly key: string;
}
export interface MirCopyOps<Stop extends object, Failure extends MirCopyRefusal<Stop>> {
  readonly read: <Value>(build: () => MirCopyResult<Value, Failure>) => MirCopyResult<Value, Failure>;
  readonly record: MirCopyRecord<Stop, Failure>;
  readonly rows: <Source, Value>(source: readonly Source[], row: (read: () => Source, position: number) => MirCopyResult<Value, Failure>) =>
    MirCopyResult<readonly Value[], Failure>;
  readonly orderedRows: <Source, Value>(source: readonly Source[],
    row: (read: () => Source, position: number) => MirCopyResult<Value, Failure>,
    compare: (left: Value, right: Value) => MirCopyResult<number, Failure>,
  ) => MirCopyResult<readonly Value[], Failure>;
  readonly work: (count: number) => Failure | null;
  readonly type: (type: TyId) => TyId;
  readonly member: (value: MemberSelection) => MirCopyResult<MemberSelection, Failure>;
  readonly instance: (value: BodyInstance) => MirCopyResult<BodyInstance, Failure>;
  readonly operation: (value: TypedOperation, at: string) => MirCopyResult<TypedOperation, Failure>;
  readonly callee: (value: ResolvedCallee) => MirCopyResult<ResolvedCallee, Failure>;
  readonly indirectCallee: (value: TirIndirectCallee) => MirCopyResult<TirIndirectCallee, Failure>;
  readonly virtualCallee: (value: TirVirtualCallee) => MirCopyResult<TirVirtualCallee, Failure>;
  readonly iteratorCall: (value: IteratorCallDecision) => MirCopyResult<IteratorCallDecision, Failure>;
  readonly accessorCallee: (value: MirAccessorCallee) => MirCopyResult<MirAccessorCallee, Failure>;
}
export type MirConstantOf = (prior: ConstId) => ConstId;
export interface MirConstantImage {
  readonly constants: readonly MirConstant[];
  readonly constantOf: MirConstantOf;
}
export type ProjectMirConstantOrdinals = <Stop extends object, Failure extends MirCopyRefusal<Stop>>(
  order: (compare: (left: MirKeyedConstant, right: MirKeyedConstant) => MirCopyResult<number, Failure>) =>
    MirCopyResult<readonly MirKeyedConstant[], Failure>,
  ops: MirCopyOps<Stop, Failure>,
  missing: () => InvariantFailure,
) => MirCopyResult<MirConstantImage, Failure>;
export interface MirValueProjection<Stop extends object, Failure extends MirCopyRefusal<Stop>> {
  readonly placeBase: (read: () => MirPlaceBase) => MirCopyResult<MirPlaceBase, Failure>;
  readonly statement: (read: () => MirStatement, at: string) => MirCopyResult<MirStatement, Failure>;
  readonly terminator: (read: () => MirTerminator, at: string) => MirCopyResult<MirTerminator, Failure>;
}
export type ProjectMirValues = <Stop extends object, Failure extends MirCopyRefusal<Stop>>(
  ops: MirCopyOps<Stop, Failure>, constantOf: MirConstantOf,
) => MirValueProjection<Stop, Failure>;
export type MirLocalOwnership = "body" | "external" | "undecided";
export type LocalOwnershipOfMir = (mode: MirLocalStorageMode) => MirLocalOwnership;
export type PrintMir = (body: MirBody) => string;
export type ParseMir = (text: string) => TextParseResult<MirBody>;
export type ParseMirArrayPlan = (text: string, offset: number) => TextParseResult<MirArrayPlanText>;
export type WriteMirArrayPlan = (plan: NativeArrayPlan, write: (text: string) => void) => void;
export type CreateMirArrayPlanCodec = () => MirArrayPlanCodec;

export interface MirArrayPlanCodec {
  readonly parse: ParseMirArrayPlan;
  readonly write: WriteMirArrayPlan;
}

export interface MirArrayPlanText {
  readonly value: NativeArrayPlan;
  readonly end: number;
}
// The limit of one body's verification. Preparation and verification share the same account.
// Source root and child slots, occurrence records, candidate inventory rows and control-edge walks
// are admitted before their corresponding reads. Literal validation charges each rational remainder
// and decimal factor attempt. Other passes use the units their law text states. The account starts
// at zero for each body. `maximumWork` is the most it may reach. The caller sets it; there is no default.
export interface MirVerificationLimits {
  readonly maximumWork: number;
}

// The answer of the verifier for one body. `complete` carries every finding; an empty list is an accepted body.
// `resource-limit` says that the body's account passed `maximum`: the body is neither accepted nor found
// invalid, and no finding is reported for it.
export type MirVerification =
  | { readonly kind: "complete"; readonly violations: readonly Violation<MirRule, MirViolationSite>[] }
  | { readonly kind: "resource-limit"; readonly body: BodyId; readonly dimension: "work"; readonly maximum: number };

export interface MirVerificationContext {
  readonly requiredEntries: readonly number[];
  readonly selectedNativeFacts: SelectedNativeFacts;
  readonly limits: MirVerificationLimits;
  readonly source: TirBody;
  readonly bodyOf: (instance: BodyInstance) => TirBody | null;
  readonly types: TypeTable;
  readonly declarationOf: (definition: DefId) => InferenceDeclaration | null;
  readonly bodyOwner: (body: BodyId) => DefId | null;
}
export type VerifyMir = (
  body: MirBody,
  context: MirVerificationContext,
) => MirVerification;
