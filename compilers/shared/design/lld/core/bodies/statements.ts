/** [lld]
 * Owns: Named statement children before and after selection, in evaluation order
 * Excludes: Selecting use U, suspension W or delivery D
 */

import { design } from "../../design.js";
import type { ImplicitlyCopyable, origins, owned, uint32 } from "../../platform/core.js";
import type { List } from "../../platform/list.js";
import type { NumericOperation } from "../../types/domains/operators.js";
import type { PassingMode } from "../../types/rows/type-rows.js";
import type { ConstantId } from "../storage/constant.js";
import type { BindingRef, Point, ScopeRef, StatementRef } from "./structure.js";

/** [lld] A block retains both boundaries even with no child. */
export class Sequence {
    /** [lld] Scope entered by this sequence. */
    readonly scope: ScopeRef;
    /** [lld] Direct statements in execution order. */
    readonly children: List<StatementRef>;
    /** [lld] Arrival before the first statement. */
    readonly enter: Point;
    /** [lld] Normal exit after the last statement. */
    readonly fallthrough: Point;

    constructor(scope: ScopeRef, children: owned<List<StatementRef>>, enter: Point, fallthrough: Point) {
        design();
    }
}

/** [lld] Execute a child for its effects. */
export class Evaluate<U> {
    /** [lld] Expression whose unused result still has any required end. */
    readonly value: origins<U, value>;

    constructor(value: owned<U>) {
        design();
    }
}

/** [lld] Introduce one lexical or generated binding. */
export class Declare<U> {
    /** [lld] Storage acquired here. */
    readonly binding: BindingRef;
    /** [lld] Absent only for a declaration without initialization. */
    readonly initial: origins<U | null, initial>;
    /** [lld]
     * Point where initialization duties take effect. Install a supplied
     * value once, then follow completed, including its guard changes.
     * A failed initializer never reaches this point.
     */
    readonly complete: Point;

    constructor(binding: BindingRef, initial: owned<U | null>, complete: Point) {
        design();
    }
}

/** [lld] One destructuring action, possibly a hole. */
export class Part<U> {
    /** [lld] Selected field or element position when fixed. */
    readonly field: uint32 | null;
    /** [lld] Computed selector evaluated once if present. */
    readonly selector: origins<U | null, selector>;
    /** [lld]
     * Null for a part with no authored name, use or individual end.
     * Keep its position without reading it into a temporary. A required
     * staging slot or an individual cleanup duty still names its binding.
     * Skipped elements released together belong to Destructure.skipped.
     */
    readonly binding: BindingRef | null;
    /** [lld] Collect the remaining components at this position. */
    readonly rest: boolean;
    /** [lld]
     * Acquisition of the component by the atomic unpack. The binding
     * names the slot filled here, including the staging slot of a required
     * counted element. Only its later PatternDelivery names the transfer
     * from that same slot to the authored destination after the check.
     */
    readonly acquire: Point;

    constructor(
        field: uint32 | null,
        selector: owned<U | null>,
        binding: BindingRef | null,
        rest: boolean,
        acquire: Point,
    ) {
        design();
    }
}

/** [lld] Take parts in the checked order from one source. */
export class Destructure<U> {
    /** [lld] Subject evaluated once before extraction. */
    readonly source: origins<U, source>;
    /** [lld] Ordered actions including holes and rest. */
    readonly parts: origins<List<Part<U>>, parts>;
    /** [lld] Exit after all acquisitions. */
    readonly complete: Point;
    /** [lld] Count saved at source acquisition for later pattern checks, when requested. */
    readonly count: BindingRef | null;
    /** [lld] Storage for skipped elements held together until release. */
    readonly skipped: BindingRef | null;

    constructor(
        source: owned<U>,
        parts: owned<List<Part<U>>>,
        complete: Point,
        count: BindingRef | null,
        skipped: BindingRef | null,
    ) {
        design();
    }
}

/** [lld]
 * A required list position can be absent during unpacking. Keep its
 * staging slot in the pattern scope. Transfer its checked payload into
 * the authored binding only on success of the corresponding bound.
 */
export class PatternDelivery implements ImplicitlyCopyable {
    readonly staged: BindingRef;
    readonly binding: BindingRef;
    readonly acquire: Point;

    constructor(staged: BindingRef, binding: BindingRef, acquire: Point) {
        design();
    }
}

/** [lld] A required bound at its written position between pattern steps. */
export class PatternCheck<U> {
    /** [lld] Stored count or selected extent. */
    readonly limit: origins<U, limit>;
    /** [lld] Required zero-based position. */
    readonly index: uint32;
    /** [lld] Check before any following acquisition or default. */
    readonly check: Point;

    /** [lld] The successful move for a required name, absent for a check alone. */
    readonly delivery: PatternDelivery | null;

    constructor(limit: owned<U>, index: uint32, check: Point, delivery: PatternDelivery | null) {
        design();
    }
}

/** [lld] Test the selected destination before evaluating a conditional replacement. */
export class StoreCondition implements ImplicitlyCopyable {
    /** [lld] Observe the old value once. */
    readonly old: Point;
    /** [lld] Test presence for ??=, or use the boolean itself for &&= and ||=. */
    readonly presence: boolean;
    /** [lld] Choice between replacing and retaining. */
    readonly decision: Point;
    /** [lld] Answer on which the value, replacement and installation run. */
    readonly when: boolean;

    constructor(old: Point, presence: boolean, decision: Point, when: boolean) {
        design();
    }
}

/** [lld] Old operand used by the expression computing a compound store. */
export class StoreOperand implements ImplicitlyCopyable {
    /** [lld] Copy or borrow the selected place here, before the remaining operands. */
    readonly old: Point;
    /** [lld] Exact first read, including a read loan of a copied value. */
    readonly saved: BindingRef;

    constructor(old: Point, saved: BindingRef) {
        design();
    }
}

/** [lld] Construct a store with the ordered displacement and installation of its one destination. */
export class StorePoints implements ImplicitlyCopyable {
    readonly replace: Point;
    readonly install: Point;

    constructor(replace: Point, install: Point) {
        design();
    }
}

/** [lld] Select a location before evaluating its replacement. */
export class Store<U> {
    /** [lld] Location including saved selectors. */
    readonly place: origins<U, place>;
    /** [lld] Right operand. */
    readonly value: origins<U, value>;
    /** [lld] End or displace the old occupant here. */
    readonly replace: Point;
    /** [lld] Install even after failed replacement when the departure requires it. */
    readonly install: Point;

    /** [lld] Absent for an unconditional store. A retained value skips the entire right side. */
    readonly condition: StoreCondition | null;
    /** [lld]
     * Present for an operator call, text extension or open arithmetic
     * stored through the selected place. Plain and conditional stores
     * have no previous operand. A condition never supplies this read.
     */
    readonly previous: StoreOperand | null;

    constructor(
        place: owned<U>,
        value: owned<U>,
        points: StorePoints,
        condition: StoreCondition | null,
        previous: StoreOperand | null,
    ) {
        design();
    }
}

/** [lld] Keep computation, replacement and installation distinct on a compound assignment. */
export class UpdatePoints implements ImplicitlyCopyable {
    /** [lld] Compute using the earlier observation and the evaluated right side. */
    readonly compute: Point;
    /** [lld] Start displacement after successful computation. */
    readonly replace: Point;
    /** [lld] Commit the new value to the prepared destination. */
    readonly install: Point;
    /** [lld] Binding of the old observation. A checked body always names it. A selected body names it only in a frame across a pause. */
    readonly saved: BindingRef | null;

    constructor(compute: Point, replace: Point, install: Point, saved: BindingRef | null) {
        design();
    }
}

/** [lld] Read a selected numeric place once before evaluating the right side. */
export class Update<U> {
    /** [lld] Stable destination for the read and write. */
    readonly place: origins<U, place>;
    /** [lld] Observation of the old value. */
    readonly old: Point;
    /** [lld]
     * Binding for the value read at old, before right starts. Require a
     * saved value whenever right can change the destination or suspend.
     * Preserve it in every applicable live set. Null only if compute can
     * consume the original observation directly without rereading the place.
     */
    readonly saved: BindingRef | null;
    /** [lld] Operand evaluated after the old read. */
    readonly right: origins<U, right>;
    /** [lld] Selected width, operation and arithmetic policy. */
    readonly operation: NumericOperation;
    /** [lld] Numeric result and any computation failure. */
    readonly compute: Point;
    /** [lld] Displacement of the old occupant. */
    readonly replace: Point;
    /** [lld] Write of the computed value. */
    readonly install: Point;

    constructor(place: owned<U>, old: Point, right: owned<U>, operation: NumericOperation, points: UpdatePoints) {
        design();
    }
}

/** [lld] Keep both rights from one split in the same checked access mode. */
export class SplitBindings implements ImplicitlyCopyable {
    readonly left: BindingRef;
    readonly right: BindingRef;
    readonly mode: PassingMode;

    constructor(left: BindingRef, right: BindingRef, mode: PassingMode) {
        design();
    }
}

/** [lld] Form the two checked rights in one operation. */
export class Split<U> {
    /** [lld] Original backing. */
    readonly source: origins<U, source>;
    /** [lld] Boundary evaluated once. */
    readonly at: origins<U, at>;
    /** [lld] Binding for the prefix. */
    readonly left: BindingRef;
    /** [lld] Binding for the suffix. */
    readonly right: BindingRef;
    /** [lld] Rights granted to both parts. */
    readonly mode: PassingMode;
    /** [lld] First point covered by the split. */
    readonly begin: Point;
    /** [lld] Point where the split rights cease. */
    readonly end: Point;

    constructor(source: owned<U>, at: owned<U>, bindings: SplitBindings, begin: Point, end: Point) {
        design();
    }
}

/** [lld] Select a single statement child by a predicate. */
export class Branch<U> {
    /** [lld] Boolean input with its decision point. */
    readonly test: origins<U, test>;
    /** [lld] Child reached when true. */
    readonly yes: StatementRef;
    /** [lld] Optional false child. */
    readonly no: StatementRef | null;

    constructor(test: owned<U>, yes: StatementRef, no: StatementRef | null) {
        design();
    }
}

/** [lld] The joint test if any and its destination travel together when an arm is relocated. */
export class ArmRoute implements ImplicitlyCopyable {
    readonly decision: Point | null;
    readonly body: StatementRef;
    constructor(decision: Point | null, body: StatementRef) {
        design();
    }
}

/** [lld] One switch destination with its ordered predicates. */
export class Arm<U> {
    /** [lld] Boolean tests against the retained subject, empty for a final default. */
    readonly keys: origins<List<U>, keys>;
    /** [lld]
     * For a nonempty arm whose every key is a plain, effect-free equality of
     * the retained subject with a constant, give the constant ids in key order.
     * Otherwise null, including for the default. Keep keys in both cases.
     * Relocate the ids with the closed keys. A guard remains a separate test.
     * A writer can use labels only when its switch preserves the equality,
     * ordering and guard semantics. It never infers labels from predicates.
     */
    readonly constants: List<ConstantId> | null;
    /** [lld]
     * Null exactly when constants is null. Before selection, the points
     * on Choose belonging to this arm's keys and their joint decision.
     * At publication include all phases of the closed key expressions.
     * Exclude the subject, guard, destination and other arms.
     */
    readonly labelPoints: List<Point> | null;
    /** [lld]
     * Separate joint Test of the key results, if present. A hit skips later
     * keys. Before this test, complete the reached key decisions from
     * innermost to outermost. This test or a direct key selects the guard
     * and body or the remaining arms. Complete each enclosing decision
     * only if its chosen path rejoins normally. A default has no test.
     */
    readonly decision: Point | null;
    /** [lld] Additional test after a matching key if present. */
    readonly guard: origins<U | null, guard>;
    /** [lld] Shared destination of the matching labels. */
    readonly body: StatementRef;

    constructor(
        keys: owned<List<U>>,
        guard: owned<U | null>,
        route: ArmRoute,
        constants: owned<List<ConstantId> | null>,
        labelPoints: owned<List<Point> | null>,
    ) {
        design();
    }
}

/** [lld] Keep the chosen switch structure through closure. */
export class Choose<U> {
    /** [lld] Single evaluation used by the tests. */
    readonly subject: origins<U, subject>;
    /** [lld] Arms in source order. */
    readonly arms: origins<List<Arm<U>>, arms>;
    /** [lld] Destination when no key matches, absent for direct fallthrough or an impossible miss. */
    readonly miss: StatementRef | null;

    constructor(subject: owned<U>, arms: owned<List<Arm<U>>>, miss: StatementRef | null) {
        design();
    }
}

/** [lld] The iteration body and its exact continue and break destinations. */
export class LoopControl implements ImplicitlyCopyable {
    /** [lld] The written label is metadata. The two destination points identify the transfers. */
    readonly label: string | null;
    readonly body: StatementRef;
    readonly onContinue: Point;
    readonly onBreak: Point;

    constructor(body: StatementRef, onContinue: Point, onBreak: Point, label: owned<string | null>) {
        design();
    }
}

/** [lld]
 * The position of the test and its false edge are copyable control facts.
 * Keep the predicate as a direct owned input. Its generic type may carry a
 * finish duty and cannot be taken through a narrowed optional container.
 */
export class LoopTest implements ImplicitlyCopyable {
    readonly testAfterBody: boolean;
    readonly exhausted: Point | null;

    constructor(testAfterBody: boolean, exhausted: Point | null) {
        design();
    }
}

/** [lld] Represent pre-test, post-test and counted loops. */
export class Loop<U> {
    /** [lld] The written label is metadata. The two destination points identify the transfers. */
    readonly label: string | null;
    /** [lld] One-time initializer if supplied. */
    readonly initial: StatementRef | null;
    /** [lld] Repeated predicate if present. */
    readonly test: origins<U | null, test>;
    /** [lld]
     * Leave on the false edge of this test, null exactly when test is
     * null. Its left outcome runs the exit before reaching onBreak.
     * An explicit break has its own Leave.
     */
    readonly exhausted: Point | null;
    /** [lld] Check the predicate after each body when set. */
    readonly testAfterBody: boolean;
    /** [lld] Iteration statements. */
    readonly body: StatementRef;
    /** [lld] Optional step including the continue path. */
    readonly step: StatementRef | null;
    /** [lld] Exact continuation including a required step. */
    readonly onContinue: Point;
    /** [lld] First point outside this loop. */
    readonly onBreak: Point;

    constructor(
        initial: StatementRef | null,
        test: owned<U | null>,
        controlTest: LoopTest,
        control: LoopControl,
        step: StatementRef | null,
    ) {
        design();
    }
}

/** [lld] Traverse elements in the checked collection order. */
export class Elements implements ImplicitlyCopyable {
    /** [lld]
     * Zero-based position of the current delivered element. Required
     * for a checked use, a location or progress live across suspension.
     * Resume the same round at that position. Advance exactly once on
     * the next request, never on resumption of the current body.
     */
    readonly index: BindingRef | null;

    constructor(index: BindingRef | null) {
        design();
    }
}

/** [lld] Traverse selected scalar values. */
export class Scalars implements ImplicitlyCopyable {
    /** [lld]
     * Zero-based scalar position when required across a suspension.
     * Keep it distinct from both the delivered character and a native
     * encoding offset. As for Elements, resume before the next advance.
     */
    readonly index: BindingRef | null;

    constructor(index: BindingRef | null) {
        design();
    }
}

/** [lld] Use the selected cursor implementation. */
export class Cursor<U> {
    /** [lld]
     * Call once per request. Its mutable receiver selects the same whole
     * cursor binding initialized by the traversal source. Reuse it on
     * continue, after suspension and on every later request.
     * Its handoff is Request. Its decision tests that result for absence
     * before delivery. Yes means exhausted, no means an item is present.
     */
    readonly advance: origins<U, advance>;

    constructor(advance: owned<U>) {
        design();
    }
}

/** [lld] Ask a producer for a value, failure or exhaustion. */
export class Producer implements ImplicitlyCopyable {}

/** [lld] Governs item acquisition independently of the native loop spelling. */
export type Protocol<U> = Elements | Scalars | Cursor<U> | Producer;

/** [lld]
 * Copy the request, item delivery and loop continuation identities as a group.
 * Delivery is the acquisition point or its selected ItemDelivery. Neither
 * owns a use. The source, protocol, suspension and closing use move separately.
 */
export class TraversalBounds<D extends ImplicitlyCopyable> implements ImplicitlyCopyable {
    readonly request: Point;
    readonly item: BindingRef;
    readonly deliver: origins<D, deliver>;
    readonly exhausted: Point;
    readonly control: LoopControl;

    constructor(request: Point, item: BindingRef, deliver: D, exhausted: Point, control: LoopControl) {
        design();
    }
}

/** [lld] Bind each delivery once and preserve the exit paths. */
export class Traversal<U, W, D extends ImplicitlyCopyable> {
    /** [lld] The written label is metadata. The two destination points identify the transfers. */
    readonly label: string | null;
    /** [lld]
     * Evaluate once. Use.save names the binding holding an owned traversal
     * source on success, even when only its end uses it. For Cursor this
     * is the iterator-producing call and its result, distinct from the
     * backing iterable and delivered item. A loan keeps its actual source
     * or saved view and support, without acquiring the owner again.
     */
    readonly source: origins<U, source>;
    /** [lld] Selected form of advancement. */
    readonly protocol: origins<Protocol<U>, protocol>;
    /** [lld] Start of an item request. */
    readonly request: Point;
    /** [lld] Frame evidence for a suspending request only. */
    readonly waiting: origins<W | null, waiting>;
    /** [lld] Item storage initialized on successful delivery. */
    readonly item: BindingRef;
    /** [lld] Private acquisition point, replaced by the selected item delivery at that point. */
    readonly deliver: origins<D, bounds>;
    /** [lld] Statement executed for a delivered item. */
    readonly body: StatementRef;
    /** [lld] Point reached for the next iteration. */
    readonly onContinue: Point;
    /** [lld] Exit chosen by a break. */
    readonly onBreak: Point;
    /** [lld] Exit for a normally exhausted source. */
    readonly exhausted: Point;
    /** [lld]
     * Explicit closing use when required. A null close does not remove
     * the source's duty from its checked cleanup on break or failure.
     */
    readonly close: origins<U | null, close>;

    constructor(
        source: owned<U>,
        protocol: owned<Protocol<U>>,
        waiting: owned<W | null>,
        bounds: TraversalBounds<D>,
        close: owned<U | null>,
    ) {
        design();
    }
}

/** [lld] Catch the error that reached this particular protected region. */
export class Handler implements ImplicitlyCopyable {
    /** [lld] Storage for a named caught error if present. */
    readonly error: BindingRef | null;
    /** [lld] Statement run on handler entry. */
    readonly body: StatementRef;

    constructor(error: BindingRef | null, body: StatementRef) {
        design();
    }
}

/** [lld]
 * A flag is true if a selected Offer in that child's statement subtree
 * can reach its suspension point. Include nested regions in the same
 * routine. An absent child and every child before selection give false.
 */
export class ProtectedOffers implements ImplicitlyCopyable {
    /** [lld] The protected body alone. */
    readonly body: boolean;
    /** [lld] The handler body alone. */
    readonly handler: boolean;

    constructor(body: boolean, handler: boolean) {
        design();
    }
}

/** [lld] The three written regions, before attaching selected reachability and the continuation. */
export class ProtectedParts implements ImplicitlyCopyable {
    readonly body: StatementRef;
    readonly handler: Handler | null;
    readonly finalizer: StatementRef | null;
    readonly pending: BindingRef | null;

    constructor(
        body: StatementRef,
        handler: Handler | null,
        finalizer: StatementRef | null,
        pending: BindingRef | null,
    ) {
        design();
    }
}

/** [lld] Execute a protected statement with its bound continuations. */
export class Protected implements ImplicitlyCopyable {
    /** [lld] Protected child. */
    readonly body: StatementRef;
    /** [lld] Optional catch with its own scope. */
    readonly handler: Handler | null;
    /** [lld] Finalizer sequence whose enter event receives each FinalizeAt context. */
    readonly finalizer: StatementRef | null;
    readonly pending: BindingRef | null;
    /** [lld] Reachable item offers in the protected body and its handler. */
    readonly offers: ProtectedOffers;
    /** [lld] Continuation on normal completion. */
    readonly after: Point;

    constructor(parts: ProtectedParts, offers: ProtectedOffers, after: Point) {
        design();
    }
}

/** [lld] Start a return with a checked payload. */
export class ReturnValue<U> {
    /** [lld] Absent for a void return. */
    readonly value: origins<U | null, value>;
    /** [lld] Departure after evaluating and installing the result, including a bare return. */
    readonly leave: Point;
    /** [lld] Write of the held return value before leaving. Null when no result was staged. */
    readonly install: Point | null;

    constructor(value: owned<U | null>, leave: Point, install: Point | null) {
        design();
    }
}

/** [lld] Raise the evaluated error at the original site. */
export class ThrowValue<U> {
    /** [lld] Failure payload consumed by this throw. */
    readonly error: origins<U, error>;
    /** [lld] Departure at the error's handoff. */
    readonly leave: Point;

    constructor(error: owned<U>, leave: Point) {
        design();
    }
}

/** [lld] Exit a specific enclosing loop. */
export class BreakLoop implements ImplicitlyCopyable {
    /** [lld] Resolved target including a written label. */
    readonly loop: StatementRef;
    /** [lld] Departure of this break, separate from the destination's onBreak. */
    readonly leave: Point;

    constructor(loop: StatementRef, leave: Point) {
        design();
    }
}

/** [lld] Resume a specific enclosing loop. */
export class ContinueLoop implements ImplicitlyCopyable {
    /** [lld] Target whose continue point controls the next step. */
    readonly loop: StatementRef;
    /** [lld] Departure of this continue, separate from the destination's onContinue. */
    readonly leave: Point;

    constructor(loop: StatementRef, leave: Point) {
        design();
    }
}

/** [lld] Leave the current activation on a close path. */
export class CloseBody implements ImplicitlyCopyable {
    /** [lld] Departure of the explicit close. */
    readonly leave: Point;

    constructor(leave: Point) {
        design();
    }
}

/** [lld] Yield one item, including the body of a delegated producer traversal. */
export class Offer<U, W> {
    /** [lld] The item delivered to the requester. Its traversal, if any, owns the producer. */
    readonly value: origins<U, value>;
    /** [lld] Where the receiver accepts ownership. */
    readonly transfer: Point;
    /** [lld] Request, resume and close evidence for the offer. */
    readonly waiting: origins<W, waiting>;

    constructor(value: owned<U>, transfer: Point, waiting: owned<W>) {
        design();
    }
}

/** [lld] The complete executable statement alternatives parameterized by child, suspension and delivery facts. */
export type StatementKind<U, W, D extends ImplicitlyCopyable> =
    | Sequence
    | Evaluate<U>
    | Declare<U>
    | Destructure<U>
    | PatternCheck<U>
    | Store<U>
    | Update<U>
    | Split<U>
    | Branch<U>
    | Choose<U>
    | Loop<U>
    | Traversal<U, W, D>
    | Protected
    | ReturnValue<U>
    | ThrowValue<U>
    | BreakLoop
    | ContinueLoop
    | CloseBody
    | Offer<U, W>;
