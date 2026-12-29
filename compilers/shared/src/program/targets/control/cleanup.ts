import { Error, is, move } from "../../../platform/core.js";
import type { ImplicitlyCopyable, owned, uint32 } from "../../../platform/core.js";
import { type List, rowAt, rowCount } from "../../../platform/list.js";
import type { BindingRef, BodyStamp, Enter, Point, ScopeRef } from "../../../core/bodies/structure.js";
import type { ConstantId } from "../../../core/storage/constant.js";
import type { InstanceId, ExternalId } from "../../../core/storage/key.js";
import type { TypeId } from "../../../types/rows/type-rows.js";
import type { SourceSite } from "../../rows/program.js";
import type { Change, Departure, EntryKey, Guard, Location } from "./events.js";

export class PassOn implements ImplicitlyCopyable {}

export class EnterCleanup implements ImplicitlyCopyable {
    readonly scope: ScopeRef;
    readonly entry: EntryKey;

    constructor(scope: ScopeRef, entry: EntryKey) {
        this.scope = scope;
        this.entry = entry;
    }
}

export class Handler implements ImplicitlyCopyable {}

export type Failure = PassOn | EnterCleanup | Handler;

export class NoWork implements ImplicitlyCopyable {}

export class OrderedStart implements ImplicitlyCopyable {
    readonly index: uint32;

    constructor(index: uint32) {
        this.index = index;
    }
}

export class GeneralRef implements ImplicitlyCopyable {
    readonly owner: BodyStamp;
    readonly position: uint32;

    constructor(owner: BodyStamp, position: uint32) {
        this.owner = owner;
        this.position = position;
    }
}

export class StepRef implements ImplicitlyCopyable {
    readonly plan: GeneralRef;
    readonly position: uint32;

    constructor(plan: GeneralRef, position: uint32) {
        this.plan = plan;
        this.position = position;
    }
}

export class Arrive implements ImplicitlyCopyable {}

export class EntryRoute implements ImplicitlyCopyable {
    readonly key: EntryKey;
    readonly scope: ScopeRef | null;
    readonly start: NoWork | OrderedStart | StepRef;
    readonly success: EntryKey | Arrive;
    readonly failure: Failure | null;
    constructor(
        key: EntryKey,
        scope: ScopeRef | null,
        start: NoWork | OrderedStart | StepRef,
        success: EntryKey | Arrive,
        failure: Failure | null,
    ) {
        this.key = key;
        this.scope = scope;
        this.start = start;
        this.success = success;
        this.failure = failure;
    }
}

export class Entry {
    readonly key: EntryKey;
    readonly scope: ScopeRef | null;
    readonly sample: List<Guard>;
    readonly changes: List<Change>;
    readonly start: NoWork | OrderedStart | StepRef;
    readonly success: EntryKey | Arrive;
    readonly onFailure: Departure | null;
    readonly failure: Failure | null;
    readonly install: InstallValue | null;

    constructor(
        route: EntryRoute,
        sample: owned<List<Guard>>,
        changes: owned<List<Change>>,
        onFailure: owned<Departure | null>,
        install: owned<InstallValue | null>,
    ) {
        this.key = route.key;
        this.scope = route.scope;
        this.sample = move(sample);
        this.changes = move(changes);
        this.start = route.start;
        this.success = route.success;
        this.onFailure = move(onFailure);
        this.failure = route.failure;
        this.install = move(install);
    }
}

export class Guarded implements ImplicitlyCopyable {
    readonly sample: Guard;
    readonly yes: StepRef | null;
    readonly no: StepRef | null;

    constructor(sample: Guard, yes: StepRef | null, no: StepRef | null) {
        this.sample = sample;
        this.yes = yes;
        this.no = no;
    }
}

export class EndValue {
    readonly value: Location;
    readonly type: TypeId;
    readonly hook: InstanceId | ExternalId | null;

    constructor(value: owned<Location>, type: TypeId, hook: InstanceId | ExternalId | null) {
        this.value = move(value);
        this.type = type;
        this.hook = hook;
    }
}

export class InstallValue {
    readonly destination: Location;
    readonly source: BindingRef | ConstantId | null;
    readonly at: Point;

    constructor(destination: owned<Location>, source: BindingRef | ConstantId | null, at: Point) {
        this.destination = move(destination);
        this.source = source;
        this.at = at;
    }
}

export class EndRange implements ImplicitlyCopyable {
    readonly source: BindingRef;
    readonly bounds: Point;
    readonly element: TypeId;

    constructor(source: BindingRef, bounds: Point, element: TypeId) {
        this.source = source;
        this.bounds = bounds;
        this.element = element;
    }
}

export class EndOffer implements ImplicitlyCopyable {
    readonly value: BindingRef;

    constructor(value: BindingRef) {
        this.value = value;
    }
}

export class ReleaseStorage implements ImplicitlyCopyable {
    readonly binding: BindingRef;

    constructor(binding: BindingRef) {
        this.binding = binding;
    }
}

export type End = EndValue | EndRange | EndOffer | ReleaseStorage;

export class Install implements ImplicitlyCopyable {
    readonly entry: EntryKey;

    constructor(entry: EntryKey) {
        this.entry = entry;
    }
}

export type Work = End | Install;

export class Action {
    readonly work: Work;
    readonly site: SourceSite;
    readonly before: List<Change>;
    readonly success: StepRef | null;
    readonly failure: Departure | null;

    constructor(
        work: owned<Work>,
        site: SourceSite,
        before: owned<List<Change>>,
        success: StepRef | null,
        failure: owned<Departure | null>,
    ) {
        this.work = move(work);
        this.site = site;
        this.before = move(before);
        this.success = success;
        this.failure = move(failure);
    }
}

export type Step = Guarded | Action;

export class InitialFlag implements ImplicitlyCopyable {
    readonly guard: Guard;
    readonly value: boolean;

    constructor(guard: Guard, value: boolean) {
        this.guard = guard;
        this.value = value;
    }
}

export class EndSite implements ImplicitlyCopyable {
    readonly site: SourceSite;
    readonly activeFrom: Enter | Point | null;

    constructor(site: SourceSite, activeFrom: Enter | Point | null) {
        this.site = site;
        this.activeFrom = activeFrom;
    }
}

export class OrderedEnd {
    readonly work: End;
    readonly condition: Guard | null;
    readonly before: List<Change>;
    readonly site: SourceSite;
    readonly activeFrom: Enter | Point | null;
    readonly fails: boolean;

    constructor(
        work: owned<End>,
        condition: Guard | null,
        before: owned<List<Change>>,
        location: EndSite,
        fails: boolean,
    ) {
        this.work = move(work);
        this.condition = condition;
        this.before = move(before);
        this.site = location.site;
        this.activeFrom = location.activeFrom;
        this.fails = fails;
    }
}

export class Ordered {
    readonly ends: List<OrderedEnd>;

    constructor(ends: owned<List<OrderedEnd>>) {
        this.ends = move(ends);
    }
}

export class General {
    readonly steps: List<Step>;

    constructor(steps: owned<List<Step>>) {
        this.steps = move(steps);
    }
}

export class Region {
    readonly scope: ScopeRef;
    readonly enter: Point | null;
    readonly initial: List<InitialFlag>;
    readonly form: Ordered | GeneralRef;

    constructor(
        scope: ScopeRef,
        enter: Point | null,
        initial: owned<List<InitialFlag>>,
        form: owned<Ordered | GeneralRef>,
    ) {
        this.scope = scope;
        this.enter = enter;
        this.initial = move(initial);
        this.form = move(form);
    }
}

export function startsHere(
    start: NoWork | OrderedStart | StepRef,
    install: InstallValue | null,
    guards: boolean,
): boolean {
    return !is<NoWork>(start) || install !== null || guards;
}

export class Cleanup {
    readonly owner: BodyStamp;
    readonly entries: List<Entry>;
    readonly regions: List<Region | null>;

    readonly generals: List<General>;

    constructor(
        owner: BodyStamp,
        entries: owned<List<Entry>>,
        regions: owned<List<Region | null>>,
        generals: owned<List<General>>,
    ) {
        this.owner = owner;
        this.entries = move(entries);
        this.regions = move(regions);
        this.generals = move(generals);
    }

    first(key: EntryKey): EntryKey | Arrive {
        if (key.owner.serial !== this.owner.serial || key.position >= rowCount(this.entries)) {
            throw new Error("Cleanup entry outside this body");
        }
        const entry = rowAt(this.entries, key.position);
        const guards = rowCount(entry.sample) !== 0 || rowCount(entry.changes) !== 0;
        return startsHere(entry.start, entry.install, guards) ? entry.key : entry.success;
    }
}
