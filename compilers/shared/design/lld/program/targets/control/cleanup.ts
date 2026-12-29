/** [lld]
 * Owns: Projection of live duties and guard changes by scope, including failed ends
 * Excludes: Choosing a native layout or interpreting proof instructions
 */

import { design } from "../../../design.js";
import type { ImplicitlyCopyable, owned, uint32 } from "../../../platform/core.js";
import type { List } from "../../../platform/list.js";
import type { BindingRef, BodyStamp, Point, ScopeRef } from "../../../core/bodies/structure.js";
import type { ConstantId } from "../../../core/storage/constant.js";
import type { InstanceId, ExternalId } from "../../../core/storage/key.js";
import type { TypeId } from "../../../types/rows/type-rows.js";
import type { SourceSite } from "../../rows/program.js";
import type { Change, Departure, EntryKey, Guard, Location } from "./events.js";

/** [lld] Address a step in one region. */
export class StepRef implements ImplicitlyCopyable {
    /** [lld] Region containing the step. */
    readonly scope: ScopeRef;
    /** [lld] Local index in execution storage. */
    readonly position: uint32;

    constructor(scope: ScopeRef, position: uint32) {
        design();
    }
}

/** [lld] Deliver the surviving pending transfer to its supplied destination. */
export class Arrive implements ImplicitlyCopyable {}

/** [lld] Continue work, enter an outer region or deliver the pending transfer. */
export type Next = StepRef | EntryKey | Arrive;

/** [lld] Start at the live prefix for a departure. */
export class Entry {
    /** [lld] Stable key even when no physical work remains. */
    readonly key: EntryKey;
    /** [lld] First remaining scope if any. */
    readonly scope: ScopeRef | null;
    /** [lld] Conditions to capture before applying entry changes. */
    readonly sample: List<Guard>;
    /** [lld] Changes applied once on this entry. */
    readonly changes: List<Change>;
    /** [lld] First step, outer entry or arrival. */
    readonly first: Next;

    constructor(
        key: EntryKey,
        scope: ScopeRef | null,
        sample: owned<List<Guard>>,
        changes: owned<List<Change>>,
        first: Next,
    ) {
        design();
    }
}

/** [lld] Select work or a conditional order using the entry snapshot. */
export class Guarded implements ImplicitlyCopyable {
    /** [lld] Guard captured before changes. */
    readonly sample: Guard;
    /** [lld] Successor when the sampled flag was true. */
    readonly yes: Next;
    /** [lld] Successor when false, bypassing any omitted work and changes. */
    readonly no: Next;

    constructor(sample: Guard, yes: Next, no: Next) {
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

    constructor(value: owned<Location>, type: TypeId, hook: InstanceId | ExternalId | null) {
        design();
    }
}

/** [lld] Complete a replacement even along a required failed-end path. */
export class InstallValue {
    /** [lld] Selected destination whose old occupant was displaced. */
    readonly destination: Location;
    /** [lld] Saved replacement or a constant. */
    readonly source: BindingRef | ConstantId;
    /** [lld] Original installation point. */
    readonly at: Point;

    constructor(destination: owned<Location>, source: BindingRef | ConstantId, at: Point) {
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

/** [lld] Discharge retained physical storage without inventing an end hook. */
export class ReleaseStorage implements ImplicitlyCopyable {
    /** [lld] Storage selected for release. */
    readonly binding: BindingRef;

    constructor(binding: BindingRef) {
        design();
    }
}

/** [lld] One semantic duty or retained physical operation. */
export type Work = EndValue | EndRange | InstallValue | EndOffer | ReleaseStorage;

/** [lld] Execute one duty and handle an escaping failure once. */
export class Action {
    /** [lld] Selected work for this point. */
    readonly work: Work;
    /** [lld] Original location of a possible failed end. */
    readonly site: SourceSite;
    /** [lld] Updates before invoking the work, including duty consumption. */
    readonly before: List<Change>;
    /** [lld] Successor retaining the pending transfer. */
    readonly success: Next;
    /** [lld] Replacement and residual work when failure can escape. */
    readonly failure: Departure | null;

    constructor(
        work: owned<Work>,
        site: SourceSite,
        before: owned<List<Change>>,
        success: Next,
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

    constructor(guard: Guard, value: boolean) {
        design();
    }
}

/** [lld] Share cleanup tails within one scope. */
export class Region {
    /** [lld] Owning scope. */
    readonly scope: ScopeRef;
    /** [lld] Flags initialized on each activation. */
    readonly initial: List<InitialFlag>;
    /** [lld] Local work indexed by step position. */
    readonly steps: List<Step>;

    constructor(scope: ScopeRef, initial: owned<List<InitialFlag>>, steps: owned<List<Step>>) {
        design();
    }
}

/** [lld] Own the projection for one retained set without modifying the selection. */
export class Cleanup {
    /** [lld] Body stamp against which references were checked. */
    readonly owner: BodyStamp;
    /** [lld] One entry per departure key, including work-free exits. */
    readonly entries: List<Entry>;
    /** [lld] One position per scope, empty where no region is needed. */
    readonly regions: List<Region | null>;

    constructor(owner: BodyStamp, entries: owned<List<Entry>>, regions: owned<List<Region | null>>) {
        design();
    }
}
