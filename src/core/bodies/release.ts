import type { Id } from "../../base/identity/id.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { ImplicitlyCopyable, uint32 } from "../../platform/core.js";
import type { OperationId } from "../operations/operation.js";
import type { ScopeId } from "../storage/marks.js";
import type { PlaceId, Taken } from "../storage/place.js";
import type { Run } from "../storage/run.js";
import type { Slot, SlotId } from "../storage/slot.js";
import type { Answer, Result, Start, StartId } from "./ways.js";
import type { Support } from "./verified.js";

export type FlagId = Id<Flag>;
export type ActionId = Id<Action>;
export type RemainingPartsId = Id<RemainingParts>;
export type ReplacementId = Id<Replacement>;

export class FlagChange implements ImplicitlyCopyable {
    readonly at: StartId | ActionId;
    readonly unless: FlagId | null;
    readonly flag: FlagId;
    readonly value: boolean;

    constructor(at: StartId | ActionId, unless: FlagId | null, flag: FlagId, value: boolean) {
        this.at = at;
        this.unless = unless;
        this.flag = flag;
        this.value = value;
    }
}

export class Flag implements ImplicitlyCopyable {
    readonly scope: ScopeId;
    readonly start: boolean;
    readonly changes: Run<FlagChange>;

    constructor(scope: ScopeId, start: boolean, changes: Run<FlagChange>) {
        this.scope = scope;
        this.start = start;
        this.changes = changes;
    }
}

export class Always implements ImplicitlyCopyable { constructor() {} }

export const always = new Always();

export class IfReady implements ImplicitlyCopyable { constructor() {} }

export const ifReady = new IfReady();

export class ByFlag implements ImplicitlyCopyable {
    readonly flag: FlagId;

    constructor(flag: FlagId) { this.flag = flag; }
}

export class Release implements ImplicitlyCopyable {
    readonly place: PlaceId;
    readonly type: TypeId;
    readonly when: Always | ByFlag | IfReady;
    readonly plain: boolean;

    constructor(place: PlaceId, type: TypeId, when: Always | ByFlag | IfReady, plain: boolean) {
        this.place = place;
        this.type = type;
        this.when = when;
        this.plain = plain;
    }
}

// Only a completed action follows then. Failure has its own start and active context.

export class Action implements ImplicitlyCopyable {
    readonly scope: ScopeId;
    readonly work: Work;
    readonly then: ActionId | null;
    readonly failure: Answer;
    readonly changes: Run<FlagChange>;

    constructor(scope: ScopeId, work: Work, then: ActionId | null, failure: Answer, changes: Run<FlagChange>) {
        this.scope = scope;
        this.work = work;
        this.then = then;
        this.failure = failure;
        this.changes = changes;
    }
}

export class RunEnd implements ImplicitlyCopyable {
    readonly step: Id<Release>;

    constructor(step: Id<Release>) { this.step = step; }
}

export class Select implements ImplicitlyCopyable {
    readonly flag: FlagId;
    readonly yes: ActionId | null;
    readonly no: ActionId | null;

    constructor(flag: FlagId, yes: ActionId | null, no: ActionId | null) {
        this.flag = flag;
        this.yes = yes;
        this.no = no;
    }
}

export class Install implements ImplicitlyCopyable {
    readonly write: OperationId;
    readonly value: Taken;
    readonly place: PlaceId;

    constructor(write: OperationId, value: Taken, place: PlaceId) {
        this.write = write;
        this.value = value;
        this.place = place;
    }
}

export class EndRemaining implements ImplicitlyCopyable {
    readonly parts: RemainingPartsId;

    constructor(parts: RemainingPartsId) { this.parts = parts; }
}

export class Lose implements ImplicitlyCopyable {
    readonly result: Result;

    constructor(result: Result) { this.result = result; }
}

export type Work = RunEnd | Select | Install | EndRemaining | Lose;

export class Whole implements ImplicitlyCopyable { constructor() {} }

export class FieldPosition implements ImplicitlyCopyable {
    readonly position: uint32;

    constructor(position: uint32) { this.position = position; }
}

export class Fields implements ImplicitlyCopyable {
    readonly positions: Run<FieldPosition>;

    constructor(positions: Run<FieldPosition>) { this.positions = positions; }
}

export class Range implements ImplicitlyCopyable {
    readonly bounds: OperationId;

    constructor(bounds: OperationId) { this.bounds = bounds; }
}

export class Unclaimed implements ImplicitlyCopyable {
    readonly unpack: OperationId;

    constructor(unpack: OperationId) { this.unpack = unpack; }
}

export type LiveParts = Whole | Fields | Range | Unclaimed;

class EndOrder implements ImplicitlyCopyable {
    readonly label: string;

    constructor(label: string) { this.label = label; }
    same(other: EndOrder): boolean { return this.label === other.label; }
}

export type { EndOrder };
export const reverseAcquisition = new EndOrder("ReverseAcquisition");
export const reverseDeclaration = new EndOrder("ReverseDeclaration");
export const descendingIndex = new EndOrder("DescendingIndex");

export class RemainingParts implements ImplicitlyCopyable {
    readonly source: SlotId;
    readonly live: LiveParts;
    readonly order: EndOrder;

    constructor(source: SlotId, live: LiveParts, order: EndOrder) {
        this.source = source;
        this.live = live;
        this.order = order;
    }
}

export class ScopeExit implements ImplicitlyCopyable {
    readonly scope: ScopeId;
    readonly start: StartId;
    readonly first: ActionId | null;
    readonly after: ActionId | null;

    constructor(scope: ScopeId, start: StartId, first: ActionId | null, after: ActionId | null) {
        this.scope = scope;
        this.start = start;
        this.first = first;
        this.after = after;
    }
}

export class FirstStore implements ImplicitlyCopyable { constructor() {} }

export class Occupied implements ImplicitlyCopyable {
    readonly parts: RemainingPartsId;

    constructor(parts: RemainingPartsId) { this.parts = parts; }
}

export class Conditional implements ImplicitlyCopyable {
    readonly flag: FlagId;
    readonly yes: ReplacementId;
    readonly no: ReplacementId;

    constructor(flag: FlagId, yes: ReplacementId, no: ReplacementId) {
        this.flag = flag;
        this.yes = yes;
        this.no = no;
    }
}

export type Replacement = FirstStore | Occupied | Conditional;

export class LivePath implements ImplicitlyCopyable {
    readonly supports: Run<Support>;
    readonly indices: Run<Slot>;
    readonly last: Run<Start>;
    readonly stableAddress: boolean;

    constructor(supports: Run<Support>, indices: Run<Slot>, last: Run<Start>, stableAddress: boolean) {
        this.supports = supports;
        this.indices = indices;
        this.last = last;
        this.stableAddress = stableAddress;
    }
}

export class LivePlace implements ImplicitlyCopyable {
    readonly place: PlaceId;
    readonly owner: boolean;
    readonly parts: RemainingPartsId | null;
    readonly supports: Run<Support>;
    readonly indices: Run<Slot>;
    readonly last: Run<Start>;
    readonly stableAddress: boolean;

    constructor(place: PlaceId, owner: boolean, parts: RemainingPartsId | null, path: LivePath) {
        this.place = place;
        this.owner = owner;
        this.parts = parts;
        this.supports = path.supports;
        this.indices = path.indices;
        this.last = path.last;
        this.stableAddress = path.stableAddress;
    }
}
