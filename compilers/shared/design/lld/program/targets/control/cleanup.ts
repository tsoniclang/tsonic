/** [lld]
 * Owns: Projection of live duties and guard changes by scope, including failed ends
 * Excludes: Choosing a native layout or interpreting proof instructions
 */

import { design } from "../../../design.js";
import type { ImplicitlyCopyable, mut, owned, uint32 } from "../../../platform/core.js";
import type { List } from "../../../platform/list.js";
import type { BindingRef, BodyStamp, Enter, Point, ScopeRef } from "../../../core/bodies/structure.js";
import type { ConstantId } from "../../../core/storage/constant.js";
import type { InstanceId, ExternalId } from "../../../core/storage/key.js";
import type { TypeId } from "../../../types/rows/type-rows.js";
import type { SourceSite } from "../../rows/program.js";
import type {
    Component,
    Change,
    Context,
    Departure,
    EntryKey,
    Event,
    FrameOccupancy,
    Guard,
    Location,
} from "./events.js";

/** [lld] Propagate this incoming failure unchanged. No local work or transfer handling is required. */
export class PassOn implements ImplicitlyCopyable {}

/** [lld] Begin at the first projected scope requiring cleanup, skipping empty entries. */
export class EnterCleanup implements ImplicitlyCopyable {
    /** [lld] Scope containing the first duty or required entry change. */
    readonly scope: ScopeRef;
    /** [lld] Exact entry in that scope. Preserve the original departure's pending transfer. */
    readonly entry: EntryKey;

    constructor(scope: ScopeRef, entry: EntryKey) {
        design();
    }
}

/** [lld] Handle the supplied departure locally, including a catch, finalizer or saved transfer. */
export class Handler implements ImplicitlyCopyable {}

/** [lld] Direct action for a failing exit after the native storage set is known. */
export type Failure = PassOn | EnterCleanup | Handler;

/** [lld] This entry owes no local actions. Preserve any independent changes and continue at success. */
export class NoWork implements ImplicitlyCopyable {}

/** [lld] Run the nonempty suffix of a proved order from this end through the last one. */
export class OrderedStart implements ImplicitlyCopyable {
    /** [lld] Index of the first acquired end in Ordered.ends for this exit. */
    readonly index: uint32;

    constructor(index: uint32) {
        design();
    }
}

/** [lld] Identify a general cleanup plan independently of the lexical scope owning the storage. */
export class GeneralRef implements ImplicitlyCopyable {
    /** [lld] Selected owner of the plan. */
    readonly owner: BodyStamp;
    /** [lld] Index in this projection's Cleanup.generals. */
    readonly position: uint32;

    constructor(owner: BodyStamp, position: uint32) {
        design();
    }
}

/** [lld] Address one step without consulting a lexical region's form. */
export class StepRef implements ImplicitlyCopyable {
    /** [lld] Exact plan of this replacement, residual work or general scope exit. */
    readonly plan: GeneralRef;
    /** [lld] Local position in General.steps. */
    readonly position: uint32;

    constructor(plan: GeneralRef, position: uint32) {
        design();
    }
}

/** [lld] Deliver the surviving pending transfer to its supplied destination. */
export class Arrive implements ImplicitlyCopyable {}

/** [lld] Entry identity, normal successor and projected treatment of incoming failure. */
export class EntryRoute implements ImplicitlyCopyable {
    /** [lld] Supply `Entry.key` at construction. */
    readonly key: EntryKey;
    /** [lld] Supply `Entry.scope` at construction. */
    readonly scope: ScopeRef | null;
    /** [lld] Supply `Entry.start` at construction. */
    readonly start: NoWork | OrderedStart | StepRef;
    /** [lld] Supply `Entry.success` at construction. */
    readonly success: EntryKey | Arrive;
    /** [lld] Supply `Entry.failure` at construction. */
    readonly failure: Failure | null;
    constructor(
        key: EntryKey,
        scope: ScopeRef | null,
        start: NoWork | OrderedStart | StepRef,
        success: EntryKey | Arrive,
        failure: Failure | null,
    ) {
        design();
    }
}

/** [lld]
 * Project one entry. Sample conditions, apply the entry changes and start
 * local work. Carry the pending transfer through a normal completion. An
 * incoming failure and a new failure of an end have separate answers.
 */
export class Entry {
    /** [lld] Stable index in Cleanup.entries even when nothing is retained. */
    readonly key: EntryKey;
    /** [lld] Scope owning the guards and storage, null for a direct arrival that enters no scope. */
    readonly scope: ScopeRef | null;
    /** [lld] Capture the entry conditions and guards read by unless before the first write. */
    readonly sample: List<Guard>;
    /** [lld]
     * The first entry of each checked start owns all its surviving transfer
     * writes in verified order. Apply once after sampling, including on
     * NoWork. A later entry for the same start never repeats them.
     */
    readonly changes: List<Change>;
    /** [lld] NoWork, a suffix of the scope's Ordered.ends or a step in the directly named plan. */
    readonly start: NoWork | OrderedStart | StepRef;
    /** [lld]
     * Next effective entry or Arrive with the original transfer after
     * successful local work. A projected successor never starts an empty chain.
     */
    readonly success: EntryKey | Arrive;
    /** [lld]
     * For a fallible ordered suffix only, the departure carrying its last
     * escaping error after every end. Use Cleanup.first on its entry key.
     * Arrive delivers that departure including its pending error.
     */
    readonly onFailure: Departure | null;
    /** [lld] Direct decision for the incoming failure. Null on entries without an incoming error. */
    readonly failure: Failure | null;
    /** [lld] Installation owned by this replacement, shared by its normal and residual paths. */
    readonly install: InstallValue | null;

    constructor(
        route: EntryRoute,
        sample: owned<List<Guard>>,
        changes: owned<List<Change>>,
        onFailure: owned<Departure | null>,
        install: owned<InstallValue | null>,
    ) {
        design();
    }
}

/** [lld] Select conditional order in a General region. A null arm continues at Entry.success. */
export class Guarded implements ImplicitlyCopyable {
    /** [lld] Guard captured before changes. */
    readonly sample: Guard;
    /** [lld] Local successor on true. */
    readonly yes: StepRef | null;
    /** [lld] Local successor on false, skipping the omitted work and its changes. */
    readonly no: StepRef | null;

    /** [lld]
     * Shared local continuation supplied to both arms on success. Stop
     * each arm before this step and emit it once after the choice. Either
     * arm can start here. Null means no common step in this plan before
     * Entry.success. A failure follows its own departure instead.
     */
    readonly join: StepRef | null;

    constructor(sample: Guard, yes: StepRef | null, no: StepRef | null, join: StepRef | null) {
        design();
    }
}

/** [lld] End the live value or part at its original location. */
export class EndValue {
    /** [lld] Place whose duty is consumed. */
    readonly value: Location;
    /** [lld] Closed type governing the end. */
    readonly type: TypeId;
    /** [lld] Selected explicit end function when present. */
    readonly hook: InstanceId | ExternalId | null;

    /** [lld]
     * True only for a physical end of a part or a displaced value behind a loan. Such an end
     * has no hook and cannot fail. A null hook alone does not distinguish
     * it from an observable end of a value containing other values.
     * Preserve this distinction when comparing duties and sharing suffixes.
     */
    readonly storageOnly: boolean;

    /** [lld]
     * Permission to wait for this AsyncSequence end on this path.
     * An immediate protocol ignores it. Keep the permission when
     * projecting work and distinguish it when sharing ends.
     */
    readonly mayWait: boolean;

    constructor(
        value: owned<Location>,
        type: TypeId,
        hook: InstanceId | ExternalId | null,
        storageOnly: boolean,
        mayWait: boolean,
    ) {
        design();
    }
}

/** [lld] Complete a replacement even along a required failed-end path. */
export class InstallValue {
    /** [lld] Selected destination whose old occupant was displaced. */
    readonly destination: Location;
    /** [lld]
     * Saved replacement or a constant. Null denotes the value just
     * computed by this operation for its own install, such as the result
     * of Update.compute, or a Store.value installed directly without
     * an intervening end. Preserve a computed update across the old end and
     * install it exactly once on either outcome. Never recompute it.
     */
    readonly source: BindingRef | ConstantId | null;
    /** [lld] Original installation point. */
    readonly at: Point;

    /** [lld] Occupancy at this replacement start. A guard is sampled before changes when paths disagree. */
    readonly occupied: boolean | Guard;

    /** [lld] The prior state from the write, including on the failed-end continuation. */
    readonly frameOccupancy: FrameOccupancy | null;

    constructor(
        destination: owned<Location>,
        source: BindingRef | ConstantId | null,
        at: Point,
        frameOccupancy: FrameOccupancy | null,
        occupied: boolean | Guard,
    ) {
        design();
    }
}

/** [lld] End the removed suffix in descending order after publishing the shorter length. */
export class EndRange implements ImplicitlyCopyable {
    /** [lld] Binding of the shortened collection. */
    readonly source: BindingRef;
    /** [lld] Point holding the original and new lengths. */
    readonly bounds: Point;
    /** [lld] Element type governing each end. */
    readonly element: TypeId;

    constructor(source: BindingRef, bounds: Point, element: TypeId) {
        design();
    }
}

/** [lld] End a still-ready yield in the current frame. */
export class EndOffer implements ImplicitlyCopyable {
    /** [lld] Binding holding the unclaimed value. */
    readonly value: BindingRef;

    constructor(value: BindingRef) {
        design();
    }
}

/** [lld] Discharge the entire retained binding without inventing an end hook. */
export class ReleaseStorage implements ImplicitlyCopyable {
    /** [lld] Storage selected for release. */
    readonly binding: BindingRef;

    constructor(binding: BindingRef) {
        design();
    }
}

/** [lld] A single selected end, including an observable infallible end or retained storage release. */
export type End = EndValue | EndRange | EndOffer | ReleaseStorage;

/** [lld] Execute the installation owned by the original store, including after its old end failed. */
export class Install implements ImplicitlyCopyable {
    /** [lld] Read install on this entry even if the current entry is a failed-end continuation. */
    readonly entry: EntryKey;

    constructor(entry: EntryKey) {
        design();
    }
}

/** [lld] A General region can also install a replacement between ends. */
export type Work = End | Install;

/** [lld] Execute one duty and handle an escaping failure once. */
export class Action {
    /** [lld] Selected work for this point. */
    readonly work: Work;
    /** [lld] Original location of a possible failed end. */
    readonly site: SourceSite;
    /** [lld] Updates before invoking the work, including duty consumption. */
    readonly before: List<Change>;
    /** [lld] Local successor preserving the pending transfer. Null completes this entry at Entry.success. */
    readonly success: StepRef | null;
    /** [lld] Replacement and residual work when failure can escape. */
    readonly failure: Departure | null;

    constructor(
        work: owned<Work>,
        site: SourceSite,
        before: owned<List<Change>>,
        success: StepRef | null,
        failure: owned<Departure | null>,
    ) {
        design();
    }
}

/** [lld] A conditional decision or one action in a scope. */
export type Step = Guarded | Action;

/** [lld] Initialize ownership evidence at region entry. */
export class InitialFlag implements ImplicitlyCopyable {
    /** [lld] Flag owned by this scope. */
    readonly guard: Guard;
    /** [lld] Value at entry to a fresh activation. */
    readonly value: boolean;

    /** [lld]
     * True unless every incoming path in the written structure supplies
     * a write before each read. Join all entries to a shared finalizer
     * independent of saved outcomes. False permits omitting only the
     * initial write. Declare the guard on each fresh entry.
     */
    readonly initialRead: boolean;

    /** [lld]
     * A retained change can follow another in the same activation,
     * including on a loop back edge. First writes on mutually exclusive
     * exits alone leave this false. Count changes only, excluding the
     * initial value. A target that writes the initial value for initialRead
     * and applies any change therefore writes at least twice.
     */
    readonly rewritten: boolean;

    constructor(guard: Guard, value: boolean, initialRead: boolean, rewritten: boolean) {
        design();
    }
}

/** [lld] Pair the end's source location with the beginning of its protected interval. */
export class EndSite implements ImplicitlyCopyable {
    /** [lld] Supply OrderedEnd.site. */
    readonly site: SourceSite;
    /** [lld] Supply OrderedEnd.activeFrom. */
    readonly activeFrom: Enter | Point | null;

    constructor(site: SourceSite, activeFrom: Enter | Point | null) {
        design();
    }
}

/** [lld] One end in a proved order. A false condition skips both the end and its changes. */
export class OrderedEnd {
    /** [lld] Selected end of this live value, part or storage. */
    readonly work: End;
    /** [lld] Named entry snapshot to test. Null needs no guard on entries that select this end. */
    readonly condition: Guard | null;
    /** [lld] Consume this duty before its end, applying guarded changes against their snapshot. */
    readonly before: List<Change>;
    /** [lld] Original location of the end. */
    readonly site: SourceSite;
    /** [lld]
     * Enter certifies a duty from the start of each activation of the owning
     * scope through every exit, including failures before the first child.
     * A Point certifies the same uninterrupted duty after that acquisition
     * completes successfully. Its own failure is outside the interval.
     * Null certifies no interval. Follow the individual entries even when
     * condition is null. In particular an exit after a move can skip this end.
     * Never infer an interval from a parameter, declaration or source site.
     * A gapless replacement retains this start. End the occupant live at
     * exit, even if the last replacement installed it on a failure path.
     * This certifies only the interval. Entry.success and Entry.onFailure still supply the residual.
     */
    readonly activeFrom: Enter | Point | null;
    /** [lld] This end can replace the pending error. Later ends must still run. */
    readonly fails: boolean;

    constructor(
        work: owned<End>,
        condition: Guard | null,
        before: owned<List<Change>>,
        location: EndSite,
        fails: boolean,
    ) {
        design();
    }
}

/** [lld]
 * Publish each common suffix with its active interval once per scope, keeping each exit's residual transfer and payload separate.
 * Compare the actual remaining work on success and failure, independent of
 * step and entry numbers. Equivalent copies in different incoming contexts
 * form one Ordered suffix when each entry preserves its own residual after
 * the last failure. Publish activeFrom for every proved uninterrupted duty,
 * including across gapless replacements and protected transfers. Never
 * absorb a local installation or an intervening finalizer into that suffix.
 * Every entry selects a suffix. Execute its enabled ends once in order,
 * retaining the most recent failure until the list is exhausted. Use
 * Entry.onFailure if any end failed, otherwise Entry.success.
 */
export class Ordered {
    /** [lld] Exact end order with one optional named condition per item. */
    readonly ends: List<OrderedEnd>;

    constructor(ends: owned<List<OrderedEnd>>) {
        design();
    }
}

/** [lld] Explicit conditional order, installations or divergent residual work which cannot use Ordered. */
export class General {
    /** [lld] Actions and decisions of this one local operation or scope exit. Enter at the supplied StepRef. */
    readonly steps: List<Step>;

    constructor(steps: owned<List<Step>>) {
        design();
    }
}

/** [lld] Shared chooses one proved cleanup form for each scope requiring work or tracked state. */
export class Region {
    /** [lld] Owning scope. */
    readonly scope: ScopeRef;
    /** [lld]
     * Exact Sequence.enter for this scope. Null identifies a scope with
     * no owning Sequence, initialized at fresh routine entry instead.
     */
    readonly enter: Point | null;
    /** [lld]
     * Declare on each fresh entry and initialize when initialRead is true.
     * Published changes establish the state before each later guard use,
     * including across a loop backedge. Resumption preserves the current state.
     */
    readonly initial: List<InitialFlag>;
    /** [lld] Form of this lexical exit only. A local store has a separate entry and plan. */
    readonly form: Ordered | GeneralRef;

    constructor(
        scope: ScopeRef,
        enter: Point | null,
        initial: owned<List<InitialFlag>>,
        form: owned<Ordered | GeneralRef>,
    ) {
        design();
    }
}

/** [lld] Projection and keyed lookup must keep exactly the same actions, installations and guard effects. */
export function startsHere(
    start: NoWork | OrderedStart | StepRef,
    install: InstallValue | null,
    guards: boolean,
): boolean {
    design();
}

/** [lld] One local action sequence shared by these rows of a single event in a native finalizer. */
export class NativeGroup {
    /** [lld] Stamped point owning these indices. */
    readonly point: Point;
    /** [lld] First member. Its local work applies to the group, never its pending transfer. */
    readonly representative: uint32;
    /** [lld] Indices into this Event.at, in original order. */
    readonly indices: List<uint32>;

    constructor(point: Point, representative: uint32, indices: owned<List<uint32>>) {
        design();
    }
}

/** [lld] Own the projection for one retained set without modifying the selection. */
export class Cleanup {
    /** [lld] Body stamp against which references were checked. */
    readonly owner: BodyStamp;
    /** [lld] Index by the checked EntryKey.position for the projection's failure and start answers. */
    readonly entries: List<Entry>;
    /** [lld] Index by scope position. Null means no local work or guard storage is required. */
    readonly regions: List<Region | null>;

    /** [lld] General plans for local work and for scopes which require explicit successors. */
    readonly generals: List<General>;

    constructor(
        owner: BodyStamp,
        entries: owned<List<Entry>>,
        regions: owned<List<Region | null>>,
        generals: owned<List<General>>,
    ) {
        design();
    }

    /** [lld]
     * Resolve a checked start in this projection. Check the body stamp
     * and range. In one lookup return the key itself for local work, an
     * installation, a sample or a change. Otherwise return the projected
     * entry's already resolved success. Arrive means deliver the supplied
     * transfer directly, preserving its destination and continuation.
     * Use this for departures, replacements, ordered onFailure and failed
     * actions. Never follow a chain to discover the first effective entry.
     */
    first(key: EntryKey): EntryKey | Arrive {
        design();
    }

    /** [lld]
     * Partition this event's rows by the work a native finalizer must
     * perform with this retained set. Check the event's owner. Return
     * nonempty groups in order of first occurrence, covering each index
     * exactly once. Keep the exact contexts and continuations on Event.
     *
     * Compare corresponding signals after first, including applicability,
     * replacement, delivered type and receiver completion. Compare effective
     * work through both successors, including samples, changes, end order,
     * installations, failures and local destinations. Distinct keys alone
     * do not distinguish work. Equal first keys alone do not prove it.
     *
     * A native finally preserves each incoming transfer. Treat resumption
     * of that row's own pending transfer as one terminal after all local
     * work agrees. Preserve intervening cleanup, displaced payloads, catches,
     * nested finalizer entries, escaping overrides and closing paths.
     * Never substitute the representative's waiting or closing chain.
     *
     * Write the lexical finalizer once. One group needs no selector.
     * Otherwise select at this event using its checked index. Explicit
     * transfer dispatch still uses the exact original row.
     */
    nativeGroups(event: Event): List<NativeGroup> {
        design();
    }
}

/** [lld] Compare guard identity in this projection, including absence. */
export function sameGuard(a: Guard | null, b: Guard | null): boolean {
    design();
}

/** [lld] Compare the source instance, file and complete span across local body stamps. */
export function sameSite(a: SourceSite, b: SourceSite): boolean {
    design();
}

/** [lld] Compare end work, origin, changes and fallibility. An installation is separate work. */
export function sameEnd(a: Action, b: Action): boolean {
    design();
}

/** [lld] Compare exact escaping errors, allowing the specified count of already crossed scopes. */
export function compatible(left: Departure, right: Departure, skip: uint32): boolean {
    design();
}

/** [lld]
 * Compare both successors of the remaining cleanup by effect, with no
 * substitution for the saved transfer. During ordering, forbid crossing
 * an installation by its site. In nativeGroups compare the actual
 * installation and compare transfers relative to their event rows.
 * Event.resumesWaiting makes only the terminal resumption independent
 * of the active row. Include the whole completed entry chain, even the
 * residual ends beyond ResumeWaiting. Distinct ends need distinct groups.
 */
export function sameResidual(all: Cleanup, left: uint32, right: uint32): boolean {
    design();
}

/** [lld] Compare local positions only within a proven correspondence between two instances of one template. A projected field or index derives its type from the corresponding root. Match an arm by its original template step or identical closed payload. Compare shared fields only when their complete member tables agree. */
export function components(a: List<Component>, b: List<Component>): boolean {
    design();
}
export function location(a: Location | null, b: Location | null): boolean {
    design();
}

/** [lld] Compare selected work within a body or at corresponding template positions. In the latter case derive structural end types from the paired locations. Preserve explicit hook identity. */
export function sameWork(a: Work, b: Work, template: boolean): boolean {
    design();
}
export function sameChanges(a: List<Change>, b: List<Change>): boolean {
    design();
}
/** [lld] Use exact location identity within a body. Check local positions, phases and occupancy at corresponding template positions. */
export function sameInstallation(a: InstallValue | null, b: InstallValue | null, template: boolean): boolean {
    design();
}

/** [lld]
 * Entry correspondence for two instances of one retained template.
 * Record unpaired entries only for direct propagation of an owned error
 * from a retained requirement to the routine exit. Require an empty
 * continuation and context. Record each crossed scope once, in order.
 * The cleanup comparison validates the complete chain and pairs every
 * other entry in order before any reference is compared. With no such
 * chains use local positions directly. No entry can pair with a skipped one.
 */
export class EntryOrder {
    constructor() {
        design();
    }
    omit(this: mut<EntryOrder>, side: uint32, transfer: Departure): boolean {
        design();
    }
    right(left: uint32): uint32 | null {
        design();
    }
    same(left: EntryKey, right: EntryKey): boolean {
        design();
    }

    /** [lld] Only the head of a checked propagation chain can account for a missing failed arm. */
    propagates(side: uint32, entry: EntryKey): boolean {
        design();
    }

    /** [lld]
     * Validate every unpaired entry against its scope. Require NoWork and
     * PassOn with no samples, changes, installation or failure action.
     * Success must be the next entry of this same chain or its final arrival.
     * Pair all remaining entries in order, rejecting a length mismatch.
     */
    align(this: mut<EntryOrder>, a: Cleanup, b: Cleanup): boolean {
        design();
    }

    /** [lld] Match what waits where two bodies of one template reach the same place. Pair every finalizer that still waits with the one of the same body, pending payload, resume path and closing points. */
    sameContext(a: Context, b: Context): boolean {
        design();
    }

    /** [lld] Match a template departure at a cleanup or ordinary transfer. Preserve pending payload and mode, crossed scopes, entry, destination and context. A definition with a finally block is shared like any other. */
    sameDeparture(x: Departure, y: Departure): boolean {
        design();
    }
}
