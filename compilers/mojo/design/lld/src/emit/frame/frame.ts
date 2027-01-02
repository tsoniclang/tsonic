import type { TypeId } from "@types/rows/type-rows";
/** [lld] Record the single signature origin and the current return expression while writing it. Only a local that joins this expression uses the signature origin. */
/** [lld] A binding can keep its default representation, expose a view of an owned declaration, or refer directly to a borrowed whole union. */
/** [lld] The advance of a local continue is the already selected simple assignment, or null when the loop header handles the transfer. */
/** [lld] Field homes live on the block stack. Distinguish roots by source binding from nested parents by their actual native field expression. Reuse the same home for every subsequent projection within that scope. */
/** [lld] For authored local bindings and fallback suggestions pass the selected spelling to the native binding. Retain the source stem for scope priority. */
import type { Suggestion } from "@program/targets/selection/suggestions";
/** [lld] Use the checked binding name on a declaration and shared suggestion and first suffix on a save. An additional native save without a shared expression takes the name of its function in the native operation. Reuse a direct reference when neither storage nor separate evaluation is required. */
/** [lld]
 * Owns: The native routine, current block and named joins under construction.
 * Excludes: Shared semantics, matching proof steps or carrying a second executable representation.
 */

import { design } from "../../../design.js";
import { Id } from "@base/identity/id";
import type { IdList } from "@base/identity/list";
import { PairIndex } from "@base/identity/pair-index";
import { Uint32Vector } from "@base/identity/uint32-vector";
import { StatementRef } from "@core/bodies/structure";
import type { ExpressionRef, ScopeRef, BindingRef, Point } from "@core/bodies/structure";
import type { ConstantId } from "@core/storage/constant";
import type { ClosureId } from "@core/storage/key";
import type { ImplicitlyCopyable, mut, uint32, borrow, owned } from "@platform/core";
import type { List } from "@platform/list";
import type { Emission, SelectedBody } from "@program/targets/control/bodies";
import type { Cleanup } from "@program/targets/control/cleanup";
import type { Event, Guard, Arrival, EntryKey, Pending } from "@program/targets/control/events";
import type { ExpressionId } from "./expression.js";
import type { Link } from "./link.js";
import type { PackedValue } from "../values/packed.js";
import type { Loose, Splits } from "../../selection/flow/splits.js";
import { Binding } from "../../tree/binding.js";
import type { Block } from "../../tree/block.js";
import type { Expression } from "../../tree/expression.js";
import type { Assign, Statement, Variable } from "../../tree/statement.js";
import type { Type } from "../../tree/type.js";

/** [lld] The physical representation chosen once for this binding. */
export class Home {
    /** [lld] Native storage type, absent for an elided name. */
    readonly type: Id<Type> | null;
    /** [lld] Field in the typed activation when storage crosses a pause. */
    field: string | null;
    /** [lld] This storage requires a consuming use at its projected end. */
    readonly explicitEnd: boolean;
    /** [lld] Keep only an empty slot with an end, a loan or storage without a native zero. Suspended plain scalars use ordinary fields. */
    readonly guarded: boolean;
    /** [lld] The arrow that this local names if every use of it is a direct call. The variable then holds the struct with the captures, or nothing. */
    readonly arrow: ClosureId | null;
    /** [lld] Record only native choices. The selected binding retains its own rights. */
    constructor(
        type: Id<Type> | null,
        field: string | null,
        explicitEnd: boolean,
        guarded: boolean,
        arrow: ClosureId | null,
    ) {
        design();
    }
}

/** [lld] One host or device activation. Each generated frame owns its output independently. */
export class Frame {
    /** [lld] One independent obligation record from this selected body. Only the operation implementing an outcome records it. */
    emission: Emission;
    /** [lld] The root scope whose ordered ends are emitted once in driver close for a suspended body or in nested native finalizers for a synchronous body. Null when each entry emits its own work. */
    terminal: ScopeRef | null;
    /** [lld] Kernel position belongs to the individual device routine input, never the module or variant. */
    position: ExpressionId | null;
    /** [lld] Checked access to the current device position. */
    at(): ExpressionId {
        design();
    }
    /** [lld] Module tree, names and actual native dependencies. */
    link: mut<Link, link>;
    /** [lld] Sole source of executable nodes and event answers. */
    readonly body: borrow<SelectedBody, body>;
    /** [lld] Preselected representation in binding order. This writer state is used even when no native activation is emitted. */
    storage: List<Home>;
    /** [lld] Selected waiting and closing context for this native arm. */
    context: ActiveRow | null;
    /** [lld] Current suspended finalizer destination, distinct from the context inside its suite. */
    route: FinalRoute | null;
    /** [lld] Lexical selector for distinct native fallthrough cleanup groups. The native suite retains its own transfer. */
    nativeRoutes: List<FinalRoute>;
    /** [lld] The native release expression prepared for the current call's EndRange. Never persists across calls. */
    removed: RemovedRange | null;
    /** [lld] Use Event.index against the named entry row for a different phase. Keep exact indices local to the published event. */
    contextAt(event: Event): uint32 {
        design();
    }
    /** [lld] Append the statements of a finished block to the block that is being written, with their order and identity. */
    include(this: mut<Frame>, block: Block): void {
        design();
    }
    /** [lld] Whether Mojo can come to the end of the block that is being written, by the last native statement. */
    passes(): boolean {
        design();
    }
    /** [lld] Write the stop for a place that Mojo can reach and the checked program cannot. */
    unreached(this: mut<Frame>): void {
        design();
    }
    /** [lld] An exit gives its payload a name in its own block. The other exits do not see that name: read it before and restore it after the block. */
    alias(id: BindingRef): uint32 {
        design();
    }
    restore(this: mut<Frame>, id: BindingRef, alias: uint32): void {
        design();
    }
    /** [lld] Count native resume labels allocated so far, for routing into a child without inspecting the source a second time. */
    mark(): uint32 {
        design();
    }
    /** [lld] End a region that already tests all its own entry labels. Start the next segment at the following instruction. */
    seal(this: mut<Frame>): void {
        design();
    }
    /** [lld] Guard names keyed by scope and flag. */
    flags: PairIndex;
    /** [lld] Stack of guard snapshots. Nested failure entries can sample the same flag independently. */
    samples: List<Snapshot>;
    /** [lld] Active native loops in lexical order. Store only transfers crossing each actual boundary. */
    loops: List<LoopBoundary>;
    /** [lld] The native `try` statements with a handler around the current place, the innermost last. */
    catching: List<CatchBoundary>;
    /** [lld] The handler that is being written uses the error that it caught. Without a use its head is `except:`. */
    failureRead: boolean;
    /** [lld] An exit with a failure leaves the whole body. */
    raises: boolean;
    /** [lld] The number of places written so far that can raise in Mojo. A `try` compares it before and after its body. A native function without `raises` does not count. */
    loud: uint32;
    /** [lld] Native executor supplied by the selected signature. */
    resultOrigin: Id<Type> | null;
    returning: ExpressionRef | null;
    loop: ExpressionId | null;
    /** [lld] Native scalar destination during a synchronous protected suite that ends with a return. Clear before rendering its finalizer so a replacing error or suspension supersedes the pending return. A return, break or continue cannot leave the finalizer. */
    pendingReturn: ReturnSlot | null;
    /** [lld] A native alias requested while writing the current body. Only decides whether a native iteration binder has a spelling. Never use for source liveness or release. */
    aliasesUsed: Uint32Vector;
    /** [lld] By binding: one for a capture that stands in a Keep of the environment. A move out of it is `take`. */
    captured: Uint32Vector;
    /** [lld] By binding: one if its name is a native reference. A read of it is the name itself, without `[]`. */
    references: Uint32Vector;
    /** [lld] By binding: one for an operand that owns in the program and here is the loan of a constant. */
    private views: Uint32Vector;
    /** [lld] Native Keep locals reserved before alternatives for the selected result's backing roots. Only describes emitted storage. */
    outer: Uint32Vector;
    /** [lld] Environment input of the active closure. */
    environment: ExpressionId | null;
    /** [lld] An input initializer or a native field access requests a field at this binding position. Runtime-owned child and offer storage do not request duplicate slots. */
    fields: Uint32Vector;
    /** [lld] During the paused close, Resumption.outstanding denotes the child already consumed by the runtime close chain. */
    outstanding: BindingRef | null;
    /** [lld] The name of a part of an object under construction, or null. Read by selectPlace at the first field. */
    unfinished(root: BindingRef | ExpressionId, field: uint32): ExpressionId | null {
        design();
    }
    /** [lld] Name a part that an end can reach before the object is complete. */
    buildPart(this: mut<Frame>, root: BindingRef, field: uint32, value: ExpressionId): ExpressionId {
        design();
    }
    /** [lld] The splits of this routine, or null when no field leaves a record for good. */
    splits: Splits | null;
    /** [lld] The records with fields that are there on some ways only. */
    loose: Loose | null;
    /** [lld] The loops of this routine with a continue. Null before the walk. */

    /** [lld] The store whose value is being written, if its place may take over the parts. */
    growing: Growing | null;
    /** [lld] The calls that append to that place and wait for the store. */
    grown: IdList<Expression>;
    /** [lld] A field that has its own variable from here to the end of the block. `end` drops it with the block. */
    part(this: mut<Frame>, root: BindingRef | ExpressionId, field: uint32, value: ExpressionId): void {
        design();
    }
    /** [lld] Drop the parts of this root: the object is whole, and its own name reaches the fields from here on. */
    joined(this: mut<Frame>, root: BindingRef): void {
        design();
    }
    /** [lld] The mark that finishParts returns to. Constructions nest, so the parts form a stack. */
    unfinishedParts(): uint32 {
        design();
    }
    /** [lld] Called when the object has all of its parts. Its own name reaches them from here on. */
    finishParts(this: mut<Frame>, first: uint32): void {
        design();
    }
    /** [lld] Reserve native storage for an as yet unnamed local. Record whether the outer declaration is a Keep or an ordinary native variable. Inputs, aliases, activation fields and previously allocated locals already have homes. */
    reserve(this: mut<Frame>, id: BindingRef): boolean {
        design();
    }
    /** [lld] One check for Keep access, whether selected as guarded storage or reserved as a Keep in the enclosing block. An ordinary reserved local uses assignment and keeps its native origin. A capture alias with Storage.movesOutOfCapture names the cell in the environment itself. Use the same at, take and fill as for other guarded owners. All other aliases are exposed native operands. */
    useView(this: mut<Frame>, id: BindingRef, view: boolean): void {
        design();
    }

    /** [lld] Whether the binding has a name, an alias or a field at this point, so that an origin can name it. */
    declared(id: BindingRef): boolean {
        design();
    }

    hasView(id: BindingRef): boolean {
        design();
    }

    kept(id: BindingRef): boolean {
        design();
    }
    /** [lld] The arrow that a local names if every use of it is a direct call. */
    arrow(id: BindingRef): ClosureId | null {
        design();
    }
    /** [lld] Allocate a unique output name once per binding. */
    /** [lld] Store shared suggestions as Mojo names. Their order is preserved for allocation in the final scope. */
    proposed(this: mut<Frame>, names: Suggestion): Id<Binding> {
        design();
    }
    /** [lld] An owned local or joined result moves when the active definition represents its declared type by a parameter. */
    passing(this: mut<Frame>, name: Id<Binding>, declared: TypeId | null): void {
        design();
    }
    name(this: mut<Frame>, id: BindingRef): Id<Binding> {
        design();
    }
    /** [lld] Associate the selected binding with an existing native operand. */
    bind(this: mut<Frame>, id: BindingRef, value: ExpressionId): void {
        design();
    }
    /** [lld] Address local or activation storage according to the selected home. Use concreteField to name parameterized activation fields with the origin arguments of the wrapper. */
    home(this: mut<Frame>, id: BindingRef): ExpressionId {
        design();
    }
    /** [lld] Declare a variable at the start of the step, which every part of the step sees. */
    reserveChoice(this: mut<Frame>, value: owned<Statement>): void {
        design();
    }
    /** [lld] Reserve a per-step Bool initially false. Assign the source condition at its position, before sealing that segment. A resumption chooses its arm by label without evaluating or reading the source again. */
    choice(this: mut<Frame>, test: ExpressionId): ExpressionId {
        design();
    }
    /** [lld] Look up a stable read in the active native suite. Discard the association on leaving the suite. */
    previousRead(binding: Id<Binding>): ExpressionId | null {
        design();
    }

    /** [lld] Name a shared reborrow after the supplied place and remember stable input bindings for this suite only. */
    nameRead(this: mut<Frame>, binding: Id<Binding> | null, value: ExpressionId): ExpressionId {
        design();
    }

    /** [lld] Evaluate once at this point. A loan of a plain reference or receiver already has its address. Use it directly. A dependent place still needs a reference and an owned observation still needs a value. A temporary for a consumed parameter keeps its move requirement. */
    temporary(this: mut<Frame>, value: ExpressionId, loan: boolean): ExpressionId {
        design();
    }
    /** [lld] Retain the native root, byte offset and whole storage type for a packed load by its unique native expression id. Only projection and assignment use this local address information. */
    packedValue(this: mut<Frame>, path: PackedValue): ExpressionId {
        design();
    }
    /** [lld] A saved logical value or a different read has no association with the packed address of a prior operand. */
    packed(this: Frame, value: ExpressionId): PackedValue | null {
        design();
    }
    /** [lld] Give an addressable constant a stable home. */
    constantPlace(this: mut<Frame>, id: ConstantId, type: Id<Type>, value: ExpressionId): ExpressionId {
        design();
    }
    /** [lld] Begin an empty root block and reserve names for shared cleanup and resume joins. Open body.emission(cleanup) against the very same projected entries as the writer. Shared supplies the sequential completion credit. */
    constructor(link: mut<Link>, body: SelectedBody, storage: owned<List<Home>>, cleanup: Cleanup) {
        design();
    }
    /** [lld] Register the enclosing native block of the selected source scope at sequence entry. Nested scopes can share a block. Only suspendable bodies need this correspondence. */
    enter(this: mut<Frame>, scope: ScopeRef): void {
        design();
    }
    /** [lld] Put empty step-local storage in the lexical block containing its declared scope, before its first dispatch guard. Keep generated backing storage in the routine prefix. The selected binding identity distinguishes shadowed names. Flush declarations once on block exit. */
    prepend(this: mut<Frame>, id: BindingRef, value: owned<Statement>): void {
        design();
    }
    /** [lld] Append to the current native block without moving child effects to the parent. */
    statement(this: mut<Frame>, value: owned<Statement>): void {
        design();
    }
    /** [lld] The number of statements written so far, as a mark for `answered`. */
    // Take a single declaration, retaining the complete sequence otherwise.
    takeDeclaration(this: mut<Frame>, start: uint32): Variable | null {
        design();
    }

    /** [lld] Native identity at this offset of the current open block, for source attachment. */
    writtenId(position: uint32): Id<Statement> {
        design();
    }
    written(): uint32 {
        design();
    }
    /** [lld] Give an answer a name in front of the statements written since `start`, because these can end what the answer reads. A literal or a name stays as it is. */
    answered(this: mut<Frame>, start: uint32, value: ExpressionId): ExpressionId {
        design();
    }
    /** [lld] Allocate or read the native home. Keep authored spelling and case, quoting reserved words. */
    local(this: mut<Frame>, id: BindingRef): ExpressionId {
        design();
    }
    /** [lld] Name the destination within this activation by point identity and context. */
    destination(this: mut<Frame>, point: Point, context: uint32): uint32 {
        design();
    }
    /** [lld] Seal the open native prefix at a suspension or recurrent entry. Only fresh execution and the immediately preceding selected delivery can enter it. The next prefix starts at the supplied resume label. When the prefix contains only a one-sided native if, join its test to the entry guard with short-circuit and. The entry guard stays first and the body stays conditional. */
    segment(this: mut<Frame>, state: ExpressionId, next: uint32): void {
        design();
    }
    /** [lld] Save the enclosing block while emitting a conditional child. */
    begin(this: mut<Frame>): void {
        design();
    }
    /** [lld] Seal the current native block and restore the enclosing block. Retire the reservations and names created in this block when it closes. If a finalizer appears on several exit paths each emitted copy must have its own local declarations. Routine prefixes, frame fields and outer scopes retain their storage. */
    end(this: mut<Frame>): Block {
        design();
    }
}

/** [lld] A flag read at a single entry. The innermost active entry shadows outer readings of the same guard. */
export class Snapshot implements ImplicitlyCopyable {
    readonly key: Guard;
    readonly value: ExpressionId;
    constructor(key: Guard, value: ExpressionId) {
        design();
    }
}

/** [lld] The selected loop reference and whether the transfer reaches its continue point. */
export class Crossing implements ImplicitlyCopyable {
    readonly loop: StatementRef;
    readonly again: boolean;
    constructor(loop: StatementRef, again: boolean) {
        design();
    }
}

/** [lld] Native innermost loop. A nonzero signal selects one crossing by its one-based position. No signal or test is emitted for local jumps alone. */
export class LoopBoundary {
    readonly loop: StatementRef;
    readonly signal: Id<Binding>;
    crossings: List<Crossing>;
    advance: Assign | null;
    constructor(loop: StatementRef, signal: Id<Binding>) {
        design();
    }
}

/** [lld] Native result for a protected scalar return. A sole return needs only a local. Multiple statements use the protected statement identity for a single-pass native loop and the existing loop transfer machinery. */
export class ReturnSlot implements ImplicitlyCopyable {
    /** [lld] Null if an error in the finalizer replaces every return, so no value is kept. */
    readonly value: ExpressionId | null;
    readonly boundary: StatementRef | null;
    constructor(value: ExpressionId | null, boundary: StatementRef | null) {
        design();
    }
}

/** [lld] The rest of an exit that leaves a native `try` with a handler. It runs behind that `try`, so that a failure of an outer end does not come to this handler. */
export class DeferredExit implements ImplicitlyCopyable {
    /** [lld] The first cleanup entry outside of the `try`. */
    readonly entry: EntryKey;
    /** [lld] The transfer that waits while the entries run. */
    readonly pending: Pending;
    /** [lld] Where the exit goes after its last entry. */
    readonly arrival: Arrival;
    /** [lld] The row of the event that the exit belongs to. */
    readonly context: ActiveRow | null;
    constructor(entry: EntryKey, pending: Pending, arrival: Arrival, context: ActiveRow | null) {
        design();
    }
}

/** [lld] A native `try` with a handler and the exits that leave it. The `try` stands in a native loop with one round, and an exit leaves this loop with its number in the selector. */
export class CatchBoundary {
    /** [lld] The native loop with one round around the `try`. */
    readonly loop: StatementRef;
    /** [lld] The first scope inside of the `try`. Scopes before it stand outside. */
    readonly inner: uint32;
    /** [lld] The variable with the number of the exit that was taken. */
    readonly selector: ExpressionId;
    /** [lld] The exits so far. The number of an exit is its position plus one. */
    exits: List<DeferredExit>;
    constructor(loop: StatementRef, inner: uint32, selector: ExpressionId) {
        design();
    }
}

/** [lld] A shared event and the exact outcome selected there. */
export class ActiveRow implements ImplicitlyCopyable {
    readonly point: Point;
    readonly index: uint32;
    constructor(point: Point, index: uint32) {
        design();
    }
}

/** [lld] Typed landing pad for the protected body of a suspending finalizer. */
export class FinalRoute implements ImplicitlyCopyable {
    readonly target: StatementRef;
    readonly boundary: StatementRef;
    readonly selector: ExpressionId;
    constructor(target: StatementRef, boundary: StatementRef, selector: ExpressionId) {
        design();
    }
}

/** [lld] The base of this frame with the type of its result, also where the frame has origins of its own. */
export function concreteBase(frame: mut<Frame>): ExpressionId {
    design();
}

/** [lld] Prepare the native release of the removed list suffix or the selected slot using already evaluated operands. Its exact invocation point is EndRange.bounds. */
export class RemovedRange implements ImplicitlyCopyable {
    readonly at: Point;
    readonly action: ExpressionId;
    constructor(at: Point, action: ExpressionId) {
        design();
    }
}

/** [lld] Pair an empty local declaration with the source binding whose reservation expires at this block boundary. */
class LocalDeclaration implements ImplicitlyCopyable {
    readonly binding: BindingRef;
    readonly statement: Id<Statement>;
    constructor(binding: BindingRef, statement: Id<Statement>) {
        design();
    }
}

/** [lld] The store that is being written and its place, or the content of that place that grows. */
export class Growing implements ImplicitlyCopyable {
    readonly store: StatementRef;
    readonly place: ExpressionId;
    constructor(store: StatementRef, place: ExpressionId) {
        design();
    }
}
