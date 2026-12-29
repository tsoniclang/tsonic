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

export class StepRef implements ImplicitlyCopyable {
    readonly scope: ScopeRef;
    readonly position: uint32;

    constructor(scope: ScopeRef, position: uint32) {
        design();
    }
}

export class Arrive implements ImplicitlyCopyable {}

// Arrive delivers the current pending transfer. An EntryKey enters an outer
// region. Preserve pending data until an explicit replacement.

export type Next = StepRef | EntryKey | Arrive;

export class Entry {
    readonly key: EntryKey;
    readonly scope: ScopeRef | null;
    readonly sample: List<Guard>;
    readonly changes: List<Change>;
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

export class Guarded implements ImplicitlyCopyable {
    readonly sample: Guard;
    readonly yes: Next;
    readonly no: Next;

    constructor(sample: Guard, yes: Next, no: Next) {
        design();
    }
}

export class EndValue {
    readonly value: Location;
    readonly type: TypeId;
    readonly hook: InstanceId | ExternalId | null;

    constructor(value: owned<Location>, type: TypeId, hook: InstanceId | ExternalId | null) {
        design();
    }
}

export class InstallValue {
    readonly destination: Location;
    readonly source: BindingRef | ConstantId;
    readonly at: Point;

    constructor(destination: owned<Location>, source: BindingRef | ConstantId, at: Point) {
        design();
    }
}

export class EndRange implements ImplicitlyCopyable {
    readonly source: BindingRef;
    readonly bounds: Point;
    readonly element: TypeId;

    constructor(source: BindingRef, bounds: Point, element: TypeId) {
        design();
    }
}

export class EndOffer implements ImplicitlyCopyable {
    readonly value: BindingRef;

    constructor(value: BindingRef) {
        design();
    }
}

export class ReleaseStorage implements ImplicitlyCopyable {
    readonly binding: BindingRef;

    constructor(binding: BindingRef) {
        design();
    }
}

export type Work = EndValue | EndRange | InstallValue | EndOffer | ReleaseStorage;

// Failure replaces the pending transfer and enters its own residual path.
// A skip bypasses work and all changes belonging to that work.

export class Action {
    readonly work: Work;
    readonly site: SourceSite;
    readonly before: List<Change>;
    readonly success: Next;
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

export type Step = Guarded | Action;

export class InitialFlag implements ImplicitlyCopyable {
    readonly guard: Guard;
    readonly value: boolean;

    constructor(guard: Guard, value: boolean) {
        design();
    }
}

export class Region {
    readonly scope: ScopeRef;
    readonly initial: List<InitialFlag>;
    readonly steps: List<Step>;

    constructor(scope: ScopeRef, initial: owned<List<InitialFlag>>, steps: owned<List<Step>>) {
        design();
    }
}

export class Cleanup {
    readonly owner: BodyStamp;
    readonly entries: List<Entry>;
    readonly regions: List<Region | null>;

    constructor(owner: BodyStamp, entries: owned<List<Entry>>, regions: owned<List<Region | null>>) {
        design();
    }
}
