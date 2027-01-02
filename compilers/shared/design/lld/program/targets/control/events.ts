/** [lld]
 * Publish observations, storage obligations and transfers at a typed occurrence.
 * Point identifies an event for direct access at node.events[phase]. Compare
 * points only for identity. The selected answers require no ordering of points.
 * Excludes: Instruction identities, native storage and cleanup projection
 */

import { design } from "../../../design.js";
import type { borrow, ImplicitlyCopyable, owned, uint32 } from "../../../platform/core.js";
import type { List } from "../../../platform/list.js";
import type { PassingMode, TypeId } from "../../../types/rows/type-rows.js";
import type { Fault } from "../../../types/domains/operators.js";
import type {
    BindingRef,
    BodyStamp,
    ExpressionRef,
    Phase,
    Point,
    ScopeRef,
    StatementRef,
} from "../../../core/bodies/structure.js";
import type { ConstantId, SymbolicValue } from "../../../core/storage/constant.js";
import type { SharedField } from "../../../core/bodies/expressions.js";
import type { BodyId, ModuleConstantId } from "../../../core/storage/key.js";
import type { SourceSite } from "../../rows/program.js";

/** [lld] An evaluation has its own expression identity, independent of literal ids. */
export class Computed implements ImplicitlyCopyable {
    readonly at: ExpressionRef;
    readonly type: TypeId;
    constructor(at: ExpressionRef, type: TypeId) {
        design();
    }
}

/** [lld] A number, static operand, type identity or function still selected
 * by the application. Its installation belongs to the original occurrence. */
export class SymbolicLiteral implements ImplicitlyCopyable {
    readonly value: SymbolicValue | Computed;
    readonly install: Point | null;
    constructor(value: SymbolicValue | Computed, install: Point | null, serial: uint32) {
        design();
    }

    /** [lld] Compare occurrences from the same verified template pool. */
    same(other: SymbolicLiteral): boolean {
        design();
    }
}

/** [lld] A fixed step in a selected storage path. */
export class FieldPath implements ImplicitlyCopyable {
    /** [lld] Position within the containing layout. */
    readonly index: uint32;
    /** [lld] Result type of this step. */
    readonly type: TypeId;

    constructor(index: uint32, type: TypeId) {
        design();
    }
}

/** [lld] Preserve the original element selection across later effects. */
export class SavedIndex implements ImplicitlyCopyable {
    /** [lld] Evaluated selector binding or constant. */
    readonly index: BindingRef | ConstantId | SymbolicLiteral;
    /** [lld] Selected element type. */
    readonly type: TypeId;
    /** [lld] Fixed bound where supplied. */
    readonly bound: uint32 | null;

    constructor(index: BindingRef | ConstantId | SymbolicLiteral, type: TypeId, bound: uint32 | null) {
        design();
    }
}

/** [lld] Narrow storage to a checked arm. */
export class ArmPath implements ImplicitlyCopyable {
    /** [lld] Closed payload type. */
    readonly type: TypeId;
    /** [lld] Local step in the retained template, absent for an added step or missing correspondence. Compare only within one proven template. */
    readonly templateStep: uint32 | null;

    constructor(type: TypeId, templateStep: uint32 | null) {
        design();
    }
}

/** [lld] Follow an indirection without evaluating its base again. */
export class Deref implements ImplicitlyCopyable {
    /** [lld] Referent type. */
    readonly type: TypeId;

    constructor(type: TypeId) {
        design();
    }
}

/** [lld] One projection on a stored path. */
export type Component = FieldPath | SharedField | SavedIndex | ArmPath | Deref;

/** [lld] Name a checked place independently of target storage. */
export class Location {
    /** [lld] Binding or module constant holding the base. */
    readonly root: BindingRef | ModuleConstantId;
    /** [lld] Projections in selection order. */
    readonly path: List<Component>;

    constructor(root: BindingRef | ModuleConstantId, path: owned<List<Component>>) {
        design();
    }
}

/** [lld]
 * The checked right supporting a value or one of its components. A return
 * carries its own resolved backing alternatives here, including loans passed
 * through a conversion. No writer follows a chain of input origins.
 */
export class Support {
    /** [lld] Component of the delivered value. Empty for the entire value. */
    readonly part: List<Component>;
    /** [lld]
     * Original backing proved for this alternative, including its known path.
     * A lifetime alone identifies the supporting owner. In that case reborrow
     * is false and the saved value retains the actual loan.
     */
    readonly backing: Location;
    /** [lld] Access permitted through this backing. */
    readonly rights: PassingMode;
    /** [lld] This use discharges the final dependent access on every continuation. */
    readonly last: boolean;
    /** [lld] The saved selector and backing suffice to recreate the loan at the supplied use. */
    readonly reborrow: boolean;

    constructor(
        part: owned<List<Component>>,
        backing: owned<Location>,
        rights: PassingMode,
        last: boolean,
        reborrow: boolean,
    ) {
        design();
    }
}

/** [lld] Make the selected copy and retain original ownership. */
export class CopyValue implements ImplicitlyCopyable {}

/** [lld] Transfer the value and discharge the prior owner's duty. */
export class MoveValue implements ImplicitlyCopyable {}

/** [lld] Pass a checked right without transferring the owner. */
export class Lend implements ImplicitlyCopyable {}

/** [lld] Keep the place without fetching its contents. */
export class SelectOnly implements ImplicitlyCopyable {}

/** [lld] Specify what the parent does with the evaluated input. */
export type Access = CopyValue | MoveValue | Lend | SelectOnly;

/** [lld] Delivery of one traversal item, independent of the access used to evaluate the source. */
export class ItemDelivery implements ImplicitlyCopyable {
    /** [lld] Event at which a successful request initializes the item binding. */
    readonly point: Point;
    /** [lld] Every reached path preserves the traversed collection while iteration is active. */
    readonly sourceUnchanged: boolean;
    /** [lld] Read in place with the item binding's rights, copy the item or take ownership. */
    readonly access: Lend | CopyValue | MoveValue;

    constructor(point: Point, sourceUnchanged: boolean, access: Lend | CopyValue | MoveValue) {
        design();
    }
}

/** [lld] Activate at the child's own observation. */
export class Immediate implements ImplicitlyCopyable {}

/** [lld] Select the address now and activate only after the named child succeeds. */
export class Deferred implements ImplicitlyCopyable {
    /** [lld] Child whose completion permits activation before handoff. */
    readonly child: ExpressionRef;

    constructor(child: ExpressionRef) {
        design();
    }
}

/** [lld] Activate these named arguments together at their common call handoff. */
export class Simultaneous {
    /** [lld] Exact jointly proved children in argument order, including this use. */
    readonly children: List<ExpressionRef>;

    constructor(children: owned<List<ExpressionRef>>) {
        design();
    }
}

/** [lld] State when to exercise a right independently of when its place was selected. */
export type Activation = Immediate | Deferred | Simultaneous;

/** [lld] Access to the typed operand at its last or intermediate use. */
export class Operand implements ImplicitlyCopyable {
    /** [lld] Supply `Use.expression` at construction. */
    readonly expression: ExpressionRef;
    /** [lld] Supply `Use.access` at construction. */
    readonly access: Access;
    /** [lld] Supply `Use.mode` at construction. */
    readonly mode: PassingMode;
    /** [lld] Supply `Use.last` at construction. */
    readonly last: boolean;
    /** [lld] Supply `Use.discarded` at construction. */
    readonly discarded: boolean;
    constructor(expression: ExpressionRef, access: Access, mode: PassingMode, last: boolean, discarded: boolean) {
        design();
    }
}

/** [lld] A protected call input observed directly through the end of the call. */
export class StableInput implements ImplicitlyCopyable {}

/** [lld] Observation and handoff of one operand, including its saved value. */
export class UsePoints implements ImplicitlyCopyable {
    /** [lld] Supply `Use.observe` at construction. */
    readonly observe: Point;
    /** [lld] A required save, a proven stable input, or neither. */
    readonly save: BindingRef | StableInput | null;
    /** [lld] Supply `Use.convert` at construction. */
    readonly convert: Point | null;
    /** [lld] Supply `Use.handoff` at construction. */
    readonly handoff: Point;
    /** [lld] Supply `Use.decision` at construction. */
    readonly decision: Point | null;
    constructor(
        observe: Point,
        save: BindingRef | StableInput | null,
        handoff: Point,
        decision: Point | null,
        convert: Point | null,
    ) {
        design();
    }
}

/** [lld]
 * Address one entry in Event.separations by the event point and the
 * zero-based position within it. Both refer to the selected body.
 */
export class Separation implements ImplicitlyCopyable {
    readonly point: Point;
    readonly index: uint32;

    constructor(point: Point, index: uint32) {
        design();
    }
}

/** [lld] Locations and evaluated selectors which must survive the use. */

export class Backing {
    /** [lld] Supply `Use.selectors` at construction. */
    selectors: List<BindingRef>;
    /** [lld] Supply `Use.support` at construction. */
    support: List<Support>;
    /** [lld] Supply the verified reference when constructing the child use. */
    separated: Separation | null;
    /** [lld] Supply `Use.wholeBacking` at construction. */
    wholeBacking: Location | null;
    /** [lld] Supply `Use.dropped` at construction. */
    dropped: BindingRef | null;
    constructor(
        selectors: owned<List<BindingRef>>,
        support: owned<List<Support>>,
        separated: Separation | null,
        wholeBacking: owned<Location | null>,
        dropped: BindingRef | null,
    ) {
        design();
    }
}

/** [lld] Preserve one input observation through its final handoff. */
export class Use {
    /** [lld] Child occurrence at this operand position. */
    readonly expression: ExpressionRef;
    /** [lld] Checked action on the input. */
    readonly access: Access;
    /** [lld]
     * Read, write or value convention. For an input of a call this is the convention of the called signature,
     * also for a constant, which no verified use describes.
     */
    readonly mode: PassingMode;
    /** [lld]
     * Event where the child selects its place or observes its value, including a required save.
     * A discarded result held for cleanup is observed on successful production,
     * before following the completed path. Failure produces no value to save.
     */
    readonly observe: Point;
    /** [lld]
     * Save into this binding at observe. Null permits direct use at the
     * original operand position. Preserve the observation exactly once
     * and in order. If native evaluation order or a native reference
     * requires a local, bind it there. Never infer permission to defer
     * a read, repeat a child or omit a required save.
     */
    readonly save: BindingRef | null;
    /** [lld]
     * An implicitly copied input with a stable source from observation to the end of
     * the synchronous call. Combine with the formal's readOnlyInput.
     * This grants no permission to repeat or reorder the observation.
     */
    readonly sourceUnchanged: boolean;
    /** [lld]
     * Exact point where the parent implicitly converts this observed
     * input before accepting it. Apply the outcome once at this operand,
     * before evaluating the next, even if a later failure prevents handoff.
     * A conversion reduced to a write carries the Install outcome here.
     * Null when there is no separate preparation. An explicit Cast accepts
     * its operand at the conversion itself, named by that operand's handoff.
     */
    readonly convert: Point | null;
    /** [lld] Required selector saves in evaluation order. Reuse them for later access and cleanup. */
    readonly selectors: List<BindingRef>;
    /** [lld]
     * All supporting rights at this use, including the whole loan saved
     * as a projection base when selection takes no loan of its own.
     * For a return these are its concrete result alternatives.
     */
    readonly support: List<Support>;
    /** [lld] Read this field from the named separation, or from its ordinary location when null. */
    readonly separated: Separation | null;
    /** [lld] Direct whole-slot backing certified for the delivered type, or null without that permission. */
    readonly wholeBacking: Location | null;
    /** [lld] Null when no right is activated. Activation never changes when an index or value is observed. */
    readonly activation: Activation | null;
    /** [lld] No later access, end, suspension or supported loan needs this input on any path. Grants no new move. */
    readonly last: boolean;
    /** [lld]
     * This operand lends a literal whose backing can outlive the current
     * step. Choose lasting storage at this occurrence, independently of
     * equal literals or module constants. False for every other operand.
     */
    readonly literalLoanEscapes: boolean;
    /** [lld]
     * Nobody reads this result. Still evaluate the operand, preserve
     * its effects and follow all checked cleanup and failure edges.
     */
    readonly discarded: boolean;
    /** [lld]
     * The temporary of a discarded result that needs no save, since the program cannot observe its end.
     * A target that retains this binding for release declares it here. Every other target ignores it.
     * Null for a use that is not discarded or has a save.
     */
    readonly dropped: BindingRef | null;
    /** [lld] Event where responsibility transfers to the parent, even if its invocation subsequently fails.
     * For an initializer this is its install point. Before that event a failure ends the saved
     * owner, including an owner produced by conversion. After it the receiver owns that part.
     */
    readonly handoff: Point;
    /** [lld] Read yes and no directly at this child's test. Null for an untested input. */
    readonly decision: Point | null;

    constructor(
        operand: Operand,
        points: UsePoints,
        backing: owned<Backing>,
        activation: owned<Activation | null>,
        literalLoanEscapes: boolean,
    ) {
        design();
    }
}

/** [lld] Carry an ordinary fallthrough. */
export class Normal implements ImplicitlyCopyable {}

/** [lld] Preserve a return across intervening cleanup. */
export class ReturnResult implements ImplicitlyCopyable {}

/** [lld] Carry a failure through its checked handlers. */
export class Raise implements ImplicitlyCopyable {}

/** [lld] Preserve a pending loop exit. */
export class BreakTo implements ImplicitlyCopyable {
    /** [lld] Resolved loop whose exit receives the transfer. */
    readonly loop: StatementRef;

    constructor(loop: StatementRef) {
        design();
    }
}

/** [lld] Preserve a pending loop continuation. */
export class ContinueAt implements ImplicitlyCopyable {
    /** [lld] Resolved loop whose next step receives the transfer. */
    readonly loop: StatementRef;

    constructor(loop: StatementRef) {
        design();
    }
}

/** [lld]
 * Carry the close of a suspended activation. A null payload closes it
 * normally. A non-null payload is always the failure replacing that close.
 */
export class Closing implements ImplicitlyCopyable {}

/** [lld] Identify the transfer pending while cleanup executes. */
export type Reason = Normal | ReturnResult | Raise | BreakTo | ContinueAt | Closing;

/** [lld] Retain the transfer and any displaced value. */
export class Pending implements ImplicitlyCopyable {
    /** [lld] Intended transfer before subsequent effects. */
    readonly reason: Reason;
    /** [lld] Held result or error when the transfer carries one. */
    readonly payload: BindingRef | null;
    /** [lld] Ownership of the held value. */
    readonly mode: PassingMode;

    constructor(reason: Reason, payload: BindingRef | null, mode: PassingMode) {
        design();
    }
}

/** [lld] Enter the selected error handler. */
export class CatchAt implements ImplicitlyCopyable {
    /** [lld] Catch body. */
    readonly handler: StatementRef;
    /** [lld] Optional binding for the arriving failure. */
    readonly error: BindingRef | null;

    constructor(handler: StatementRef, error: BindingRef | null) {
        design();
    }
}

/** [lld] Enter the finalizer with the current pending transfer. */
export class FinalizeAt implements ImplicitlyCopyable {
    /** [lld] Finalizer statement to execute. */
    readonly body: StatementRef;
    /** [lld]
     * Destination context at this body's Sequence.enter. Save this
     * index on arrival, after successful or failed cleanup. Read that
     * row with Event.at to obtain the active waiting and closing chains
     * for the finalizer. Neither the departing context nor the address
     * of the finalizer identifies the transfer it must resume.
     */
    readonly context: uint32;

    constructor(body: StatementRef, context: uint32) {
        design();
    }
}

/** [lld] Deliver the surviving result at the body boundary. */
export class Finish implements ImplicitlyCopyable {}

/** [lld] Identify the next semantic destination after work. */
export type Arrival = Point | CatchAt | FinalizeAt | Finish;

/** [lld] One protected transfer saved while its finalizer runs. */
export class Waiting {
    /** [lld] Protecting statement's entry point. */
    readonly protect: Point;
    /** [lld]
     * Index at this finalizer's Sequence.enter, the same as FinalizeAt.context.
     * Two returns can share one result slot and resume destination while
     * owing different ends. Preserve this index in each enclosing wait.
     */
    readonly entry: uint32;
    /** [lld] Saved reason and any held payload. */
    readonly pending: Pending;
    /** [lld] Ordered continuation of this protected transfer. */
    readonly resume: List<Arrival>;
    /** [lld] Enclosing closes when this transfer was saved. */
    readonly closing: List<Point>;

    constructor(
        protect: Point,
        entry: uint32,
        pending: Pending,
        resume: owned<List<Arrival>>,
        closing: owned<List<Point>>,
    ) {
        design();
    }
}

/** [lld]
 * The ordered waiting and closing chains of one checked transfer.
 * Event.index owns matching across events. An index is local to one event.
 */
export class Context {
    /** [lld] Suspended protected transfers, innermost first. */
    readonly waiting: List<Waiting>;
    /** [lld] Active closing points, innermost first. */
    readonly closing: List<Point>;

    constructor(waiting: owned<List<Waiting>>, closing: owned<List<Point>>) {
        design();
    }
}

/** [lld] A tracked condition of ownership or construction order. */
export class Guard implements ImplicitlyCopyable {
    /** [lld] Region owning the flag. */
    readonly scope: ScopeRef;
    /** [lld]
     * Stable key within this scope. Exactly one InitialFlag in the projected
     * region matches each surviving guard. Projection preserves the key
     * even when it removes earlier flags from the list.
     */
    readonly position: uint32;

    constructor(scope: ScopeRef, position: uint32) {
        design();
    }
}

/** [lld] One conditionally applied flag write. */
export class Change implements ImplicitlyCopyable {
    /** [lld] Flag receiving this write. */
    readonly guard: Guard;
    /** [lld] Value assigned when the write runs. */
    readonly value: boolean;
    /** [lld] Skip just this write if the sampled flag is true. */
    readonly unless: Guard | null;

    constructor(guard: Guard, value: boolean, unless: Guard | null) {
        design();
    }
}

/** [lld] Relate a departure to the same entry under any physical projection. */
export class EntryKey implements ImplicitlyCopyable {
    /** [lld] Stamp of the selected body. */
    readonly owner: BodyStamp;
    /** [lld] Index in the complete entry table. */
    readonly position: uint32;

    constructor(owner: BodyStamp, position: uint32) {
        design();
    }
}

/** [lld] Pending outcome and destination for a cleanup entry. */
export class Transfer implements ImplicitlyCopyable {
    /** [lld] Supply `Departure.entry` at construction. */
    readonly entry: EntryKey;
    /** [lld] Supply `Departure.pending` at construction. */
    readonly pending: Pending;
    /** [lld] Supply `Departure.arrival` at construction. */
    readonly arrival: Arrival;
    constructor(entry: EntryKey, pending: Pending, arrival: Arrival) {
        design();
    }
}

/** [lld] Preserve an exit even when it crosses no physical work. */
export class Departure {
    /** [lld]
     * Stable key for this checked start in every projection. Resolve it
     * with Cleanup.first even for a transfer that crosses no scope. Keep
     * the original key for its incoming failure decision. Only the
     * projection knows which guard writes survive the native storage choice.
     */
    readonly entry: EntryKey;
    /** [lld] State at departure. A FinalizeAt names its own destination state. */
    readonly context: Context;
    /** [lld] Transfer retained through intervening work. */
    readonly pending: Pending;
    /** [lld] Scopes left in execution order. */
    readonly crossed: List<ScopeRef>;
    /** [lld] First destination after cleanup. */
    readonly arrival: Arrival;
    /** [lld] Later destinations through intervening protected regions. */
    readonly continuation: List<Arrival>;

    constructor(
        transfer: Transfer,
        context: owned<Context>,
        crossed: owned<List<ScopeRef>>,
        continuation: owned<List<Arrival>>,
    ) {
        design();
    }
}

/** [lld] Record that this particular exit cannot be taken. */
export class Impossible implements ImplicitlyCopyable {}

/** [lld] Follow a verified departure with its failure location. */
export class Path {
    /** [lld] Transfer to take at this point. */
    readonly transfer: Departure;
    /** [lld] Original failure site when the path carries a fault. */
    readonly fault: SourceSite | null;

    constructor(transfer: owned<Departure>, fault: SourceSite | null) {
        design();
    }
}

/** [lld] Advance locally. An outcome that changes a guard must enter its projected path instead. */
export class ContinueHere implements ImplicitlyCopyable {
    /** [lld] Next semantic point within the construct. */
    readonly next: Point;

    constructor(next: Point) {
        design();
    }
}

/** [lld] Distinguish a local continuation, a transfer and a proved impossible exit. */
export type Outcome = ContinueHere | Path | Impossible;

/** [lld] Normal completion, failure and abrupt transfer in one context. */
export class Completion {
    /** [lld] Supply `Outcomes.completed` at construction. */
    completed: Outcome | null;
    /** [lld] Supply `Outcomes.failed` at construction. */
    failed: Outcome | null;
    /** [lld] Supply `Outcomes.left` at construction. */
    left: Outcome | null;
    /** [lld] Supply `Outcomes.completesReceiver` for this context. */
    completesReceiver: boolean;
    /** [lld] Supply `Outcomes.conditionalReceiver` from the same proof. */
    conditionalReceiver: boolean;
    constructor(
        completed: owned<Outcome | null>,
        failed: owned<Outcome | null>,
        left: owned<Outcome | null>,
        completesReceiver: boolean,
        conditionalReceiver: boolean,
    ) {
        design();
    }
}

/** [lld] Decision, exhaustion and close paths in that context. */
export class Alternatives {
    /** [lld] Supply `Outcomes.yes` at construction. */
    yes: Outcome | null;
    /** [lld] Supply `Outcomes.no` at construction. */
    no: Outcome | null;
    /** [lld] Supply `Outcomes.exhausted` at construction. */
    exhausted: Outcome | null;
    /** [lld] Supply `Outcomes.closed` at construction. */
    closed: Outcome | null;
    constructor(
        yes: owned<Outcome | null>,
        no: owned<Outcome | null>,
        exhausted: owned<Outcome | null>,
        closed: owned<Outcome | null>,
    ) {
        design();
    }
}

/** [lld]
 * Direct exits for one context. Null means the signal does not apply.
 * An applicable but excluded path is Impossible. Failure of a call after
 * handoff is at its invoke event, separate from any failed argument.
 * When a decision and completed share an event, take yes or no first
 * and run completed exactly once if that arm rejoins normally, including
 * an empty arm, before proceeding to the common successor.
 */
export class Outcomes {
    /** [lld]
     * Exact enclosing transfers still live at this phase. The Leave
     * of a throw escaping a finalizer excludes displaced waits.
     * A shared local completion leaves the surrounding context unchanged.
     */
    readonly context: Context;
    /** [lld] Local success, including delivery of a request or value. */
    readonly completed: Outcome | null;
    /** [lld] Operation or delivered error. A possible failure has a Path with the projected entry key. */
    readonly failed: Outcome | null;
    /** [lld] Nonlocal transfer, including return or jump. */
    readonly left: Outcome | null;
    /** [lld] True edge of the evaluating test. */
    readonly yes: Outcome | null;
    /** [lld] False edge of the evaluating test. */
    readonly no: Outcome | null;
    /** [lld] Normal exhaustion without installation of an item. */
    readonly exhausted: Outcome | null;
    /** [lld] Close from this precise suspended or unopened state. */
    readonly closed: Outcome | null;
    /** [lld]
     * Enter the supplied ends for contents removed by this operation,
     * including a cleared list or a truncated range, even without a failed outcome.
     * At a Store or Update replace point, enter this work before
     * completing the store. A plain initialization has no replacement,
     * including reuse of a temporary when its installation is the only
     * action and changes no guard.
     * Its successful completion carries the initialization's changes
     * before subsequent work, including the cleanup of temporaries.
     */
    readonly replacement: EntryKey | null;
    /** [lld]
     * The constructor receiver becomes definitely whole at this point in
     * this context. At root entry for an empty receiver or immediately after
     * installation, assemble the receiver on any still split incoming path.
     * Keep an already assembled receiver on other paths through the same
     * point. A false value makes no change to the receiver's representation.
     */
    readonly completesReceiver: boolean;
    /** [lld]
     * True exactly at a completion reached both with an already whole
     * receiver and with a split receiver. Only the latter path assembles
     * it. An unconditional completion needs no presence test. Always
     * false when completesReceiver is false.
     */
    readonly conditionalReceiver: boolean;
    /** [lld]
     * Payload type actually deliverable from this return, successful provider task
     * call, wait or offer in this context. Null if none can reach the recipient,
     * including a saved return displaced along every continuation.
     */
    readonly delivered: TypeId | null;

    constructor(
        completion: owned<Completion>,
        alternatives: owned<Alternatives>,
        context: owned<Context>,
        replacement: EntryKey | null,
        delivered: TypeId | null,
    ) {
        design();
    }
}

/** [lld] Verification excludes failure. Emit no bound test in either mode. */
export class Proven implements ImplicitlyCopyable {}

/** [lld] Emit the selected comparison in every mode. */
export class AlwaysCheck implements ImplicitlyCopyable {}

/** [lld] An acknowledged precondition still needs its check in test mode. */
export class TestOnly implements ImplicitlyCopyable {}

/** [lld] Selected emission policy. Acknowledgement never substitutes for a proof. */
export type BoundPolicy = Proven | AlwaysCheck | TestOnly;

/** [lld]
 * The bound of a variable-length collection. Measure the selected base
 * once at the named point and bind its length for the comparison. A target
 * using a native checked access on the same unchanged collection with the
 * same failure behavior needs no separate measurement. Measure only for a
 * check the target emits itself. Never repeat the base or selector.
 */
export class MeasuredLength implements ImplicitlyCopyable {
    /** [lld] Already evaluated collection of the indexed access or insertion. */
    readonly base: ExpressionRef;
    /** [lld] Length observation after selector evaluation and before comparison. */
    readonly at: Point;
    /** [lld] Result of the length observation, in the same selected body. */
    readonly binding: BindingRef;

    constructor(base: ExpressionRef, at: Point, binding: BindingRef) {
        design();
    }
}

/** [lld] Compare exactly the two evaluated operands at the event's fault site. */
export class BoundCheck {
    /** [lld] Already evaluated index or lower endpoint. A dynamic selector saves
     * this binding at Use.observe, before any later argument or measurement.
     * Reuse it for the check and access, including an effectful selector. */
    readonly index: Location | ConstantId | SymbolicLiteral;
    /** [lld] Fixed extent, saved endpoint or measured collection length. Never reload a mutated collection. */
    readonly length: Location | ConstantId | SymbolicLiteral | MeasuredLength;
    /** [lld] Accept equality for an inclusive endpoint. Otherwise require a strict upper bound. */
    readonly inclusive: boolean;
    /** [lld] Whether to emit a bounds failure check for the current build mode. */
    readonly policy: BoundPolicy;

    constructor(
        index: owned<Location | ConstantId | SymbolicLiteral>,
        length: owned<Location | ConstantId | SymbolicLiteral | MeasuredLength>,
        inclusive: boolean,
        policy: BoundPolicy,
    ) {
        design();
    }
}

/** [lld] The destination is uninitialized before this replacement. */
export class FrameVacant implements ImplicitlyCopyable {
    constructor() {
        design();
    }
}

/** [lld] The destination contains its previous value. */
export class FrameOccupied implements ImplicitlyCopyable {
    constructor() {
        design();
    }
}

export type FrameOccupancy = FrameVacant | FrameOccupied | Guard;

/** [lld] Verified control facts for one event independently of its source location. */
export class EventProof implements ImplicitlyCopyable {
    /** [lld] Supply `Event.reachable` at construction. */
    readonly reachable: boolean;
    /** [lld] Supply Event.resumesWaiting at construction. */
    readonly resumesWaiting: boolean;
    /** [lld] Supply Event.priorWrite from the verified installation. */
    readonly priorWrite: boolean;
    /** [lld]
     * Prior state for explicit frame storage at Store or Update replacement
     * and installation. Null without the request, off the live list, or
     * away from that write. A Guard tests presence before changes.
     */
    readonly frameOccupancy: FrameOccupancy | null;
    constructor(
        reachable: boolean,
        resumesWaiting: boolean,
        priorWrite: boolean,
        frameOccupancy: FrameOccupancy | null,
    ) {
        design();
    }
}

/** [lld] One source phase and its verified reachability. */
export class EventSite implements ImplicitlyCopyable {
    /** [lld] Supply `Event.point` at construction. */
    readonly point: Point;
    /** [lld] Supply `Event.phase` at construction. */
    readonly phase: Phase;
    /** [lld] Facts of this exact phase supplied by shared. */
    readonly proof: EventProof;
    /** [lld] Number of source separations before any entries for physical release alone. */
    readonly releaseFrom: uint32;
    constructor(point: Point, phase: Phase, proof: EventProof, releaseFrom: uint32) {
        design();
    }
}

/** [lld] An owned phase with its effects and directly addressed exits. */
export class Event {
    /** [lld] Identity of this exact occurrence and phase in its selected owner. */
    readonly point: Point;
    /** [lld] Kind of work performed here. */
    readonly phase: Phase;
    /** [lld] Whether control can reach this phase. */
    readonly reachable: boolean;
    /** [lld]
     * At Store.install, Update.install or a pattern installation,
     * some path to this write already installed the destination in
     * this lifetime, even if that value subsequently moved out.
     * False on a fresh binding and away from installations. This
     * answers neither current occupancy nor permission to mutate.
     */
    readonly priorWrite: boolean;
    /** [lld]
     * Prior state for explicit frame storage at Store or Update replacement
     * and installation. Null without the request, off the live list, or
     * away from that write. A Guard tests presence before changes.
     */
    readonly frameOccupancy: FrameOccupancy | null;
    /** [lld]
     * True only at a reachable finalizer fallthrough with at least one
     * completion, exactly when every completed outcome simply resumes its
     * own waiting transfer unchanged. No extra end, install or guard
     * change may intervene before ResumeWaiting. The resumed transfer
     * can still owe cleanup. Execute completed.entry through its effective
     * successors before letting a native finally resume the pending exit.
     * Preserve each original row even when its work can be shared.
     */
    readonly resumesWaiting: boolean;
    /** [lld] Exact bound operands and policy, another selected fault, or no check. */
    readonly check: Fault | BoundCheck | null;
    /** [lld] One row directly. Distinct entries can have the same context. Keep two or more entries as a list. */
    readonly outcomes: Outcomes | List<Outcomes>;
    /** [lld] Before this access, take these fields once in list order. Keep previously evaluated selectors. */
    readonly separations: List<Location>;
    /** [lld] Index of the first field needed only at release, or the list length. Skip those suffix fields without a target end. Preserve conditional presence. */
    readonly releaseFrom: uint32;
    /** [lld]
     * At AppendRange.install, and at the event that copies the first part of an
     * Interpolate, the matching destination store when the verified prefix can be
     * given to that store. Null for an ordinary copy or any other event.
     */
    readonly giveTo: StatementRef | null;

    constructor(
        source: EventSite,
        check: owned<Fault | BoundCheck | null>,
        outcomes: owned<Outcomes | List<Outcomes>>,
        separations: owned<List<Location>>,
        giveTo: StatementRef | null,
    ) {
        design();
    }

    /** [lld]
     * Resolve an active context when no checked index is supplied. A
     * single published answer applies directly and has index zero. For
     * several rows require exactly one match of both ordered chains.
     * Compare each protecting point, its entry index, pending reason including any loop,
     * payload and passing mode, resume destinations including catch
     * bindings and finalizer entry indices, and saved closing points.
     * Compare stamped references by owner, kind and position, points
     * also by phase. Reject a missing or ambiguous match. Writers never
     * reconstruct equality or reuse an index at a different event.
     */
    index(active: Context): uint32 {
        design();
    }

    /** [lld]
     * Read the checked answer at this event's index in constant time.
     * Use a supplied index directly, including Resumption.context at its
     * suspension event and FinalizeAt.context at the named sequence's
     * enter event. Otherwise use this event's index(active). Reject
     * an out-of-range index, including nonzero for a single answer.
     */
    at(index: uint32): borrow<Outcomes, this> {
        design();
    }
}

/** [lld] The check of a present site. The bound policy and another fault are mutually exclusive.
 * Neither operands nor departures of a closed application can be obtained from this value.
 */
export class SiteCheck implements ImplicitlyCopyable {
    readonly policy: BoundPolicy | null;
    readonly fault: Fault | null;
    readonly fails: boolean;
    constructor(policy: BoundPolicy | null, fault: Fault | null, fails: boolean) {
        design();
    }
    /** [lld] Failure is possible if a checked context has a failure path. An excluded outcome
     * is Impossible. A check alone says nothing about reachability or failure. */
    static fromEvent(event: Event): SiteCheck {
        design();
    }
    /** [lld] Same policy, fault and possibility of failure, independent of context numbers. */
    same(other: SiteCheck): boolean {
        design();
    }
}

/** [lld] Resume a wait or traversal with the delivered value on completed. */
export class ValueDelivery implements ImplicitlyCopyable {}
/** [lld]
 * Select failed at Suspension.point for the applicable Resumption.context.
 * This includes a retained task's refused admission, even when the error
 * is ready before the wait or the task arrived through a forwarding call.
 * The producer's Invoke and the timing points ready and resume do not own
 * this delivery.
 */
export class ErrorDelivery implements ImplicitlyCopyable {}
/** [lld] Enter or resume a producer on completed for the next request. */
export class RequestDelivery implements ImplicitlyCopyable {}
/** [lld] Resume a traversal on Exhausted without installing an item. */
export class ExhaustedDelivery implements ImplicitlyCopyable {}

/** [lld] A frame signal that selects an existing checked exit. */
export type Delivery = ValueDelivery | ErrorDelivery | RequestDelivery | ExhaustedDelivery;

/** [lld] Outstanding request and provided item for this resumption. */
export class PendingValues implements ImplicitlyCopyable {
    /** [lld] Supply `Resumption.outstanding` at construction. */
    readonly outstanding: BindingRef | null;
    /** [lld] Supply `Resumption.offer` at construction. */
    readonly offer: BindingRef | null;
    constructor(outstanding: BindingRef | null, offer: BindingRef | null) {
        design();
    }
}

/** [lld] Preserve one case across the pause and use it for every delivery and close. */
export class Resumption {
    /** [lld] Index in the suspension event's outcomes. Zero for a single direct row. */
    readonly context: uint32;
    /** [lld] Task or request still owned by this activation. */
    readonly outstanding: BindingRef | null;
    /** [lld] Yielded value held until acceptance. */
    readonly offer: BindingRef | null;
    /** [lld] Bindings surviving this pause. */
    readonly live: List<BindingRef>;
    /** [lld] Required loans and saved selectors. */
    readonly support: List<Support>;
    /** [lld] Applicable frame signals in this context. */
    readonly deliveries: List<Delivery>;

    constructor(
        values: PendingValues,
        context: uint32,
        live: owned<List<BindingRef>>,
        support: owned<List<Support>>,
        deliveries: owned<List<Delivery>>,
    ) {
        design();
    }
}

/** [lld] A producer certified by the selected immediate delivery proof. */
export class ImmediateProducer implements ImplicitlyCopyable {
    /** [lld] Call expression that produced this task. */
    readonly call: ExpressionRef;
    /** [lld] Exact closed instance or closure producing it. */
    readonly body: BodyId;
    /** [lld] Whether its completion must resume inline under the selected contract. */
    readonly requiresInlineResume: boolean;

    constructor(call: ExpressionRef, body: BodyId, requiresInlineResume: boolean) {
        design();
    }
}

/** [lld] Immediate and suspended continuations of this exact operation. */
export class PausePoints implements ImplicitlyCopyable {
    /** [lld] Supply `Suspension.point` at construction. */
    readonly point: Point;
    /** [lld] Supply `Suspension.ready` at construction. */
    readonly ready: Point;
    /** [lld] Supply `Suspension.pending` at construction. */
    readonly pending: Point;
    /** [lld] Supply `Suspension.resume` at construction. */
    readonly resume: Point;
    constructor(point: Point, ready: Point, pending: Point, resume: Point) {
        design();
    }
}

/** [lld] A wait, offer or request with distinct timing and delivery paths. */
export class Suspension {
    /** [lld] Event owning the applicable outcomes, including closed. */
    readonly point: Point;
    /** [lld]
     * Selected immediate delivery proof, when available. Null leaves
     * readiness unproved. It says nothing about task admission. A directly awaited call
     * with Invocation.retainsTask false still awaits its native future
     * directly. Preserve both ready and pending paths and native order.
     */
    readonly immediate: ImmediateProducer | null;
    /** [lld]
     * Whether this operation may be closed while pending. Keep its close
     * path and live state even if it can complete immediately. This fact
     * imposes no delay on a ready result.
     */
    readonly cancellable: boolean;
    /** [lld] Position reached on immediate readiness. */
    readonly ready: Point;
    /** [lld] Position that preserves the suspended state. */
    readonly pending: Point;
    /** [lld] Point after resumption without replay of the prefix. */
    readonly resume: Point;
    /** [lld] One frame case per applicable waiting and closing context. */
    readonly cases: List<Resumption>;

    constructor(
        points: PausePoints,
        immediate: ImmediateProducer | null,
        cancellable: boolean,
        cases: owned<List<Resumption>>,
    ) {
        design();
    }
}

/** [lld]
 * Compare departure context, pending transfer, arrival and continuation.
 * Use the same context equality as Event.index. The cleanup projection
 * checks crossed scopes and residual work separately.
 */
export function sameContinuation(left: Departure, right: Departure): boolean {
    design();
}

/** [lld]
 * Compare a local transfer relative to each original event row.
 * A preserved incoming wait stays with its row. Require the same
 * pending work, closing path, local arrival and nested entries.
 * A changed wait needs the full sameContinuation comparison.
 */
export function sameLocalTransfer(left: Departure, right: Departure, a: Context, b: Context): boolean {
    design();
}
