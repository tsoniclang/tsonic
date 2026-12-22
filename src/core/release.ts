import type { Id } from "../base/id.js";
import type { TypeRow, TypeId } from "../types/type-rows.js";
import type { ImplicitlyCopyable } from "../platform/core.js";
import type { Edge } from "./edge.js";
import type { ScopeId } from "./marks.js";
import type { PlaceId } from "./place.js";
import type { Run } from "./run.js";
import type { SlotId } from "./slot.js";

// A flag changes on this edge, except if the flag `unless` was set before the operation.
// The changes of a flag that is named here have no such condition themselves.
export class FlagChange implements ImplicitlyCopyable {
    readonly edge: Edge;
    readonly unless: FlagId | null;

    constructor(edge: Edge, unless: FlagId | null) {
        this.edge = edge;
        this.unless = unless;
    }
}

// Remembers how control got here. It has the value `start` when control enters the scope, also in a later round of a loop.
// Only an owner that is there from the beginning starts as true.
// A target can use an unusual value of the place instead of storage for the flag.
export class Flag implements ImplicitlyCopyable {
    readonly scope: ScopeId;
    readonly start: boolean;
    readonly set: Run<FlagChange>;
    readonly clear: Run<FlagChange>;

    constructor(scope: ScopeId, start: boolean, set: Run<FlagChange>, clear: Run<FlagChange>) {
        this.scope = scope;
        this.start = start;
        this.set = set;
        this.clear = clear;
    }
}

export type FlagId = Id<Flag>;

class Always implements ImplicitlyCopyable {
    constructor() {}
}

export type { Always };

export const always = new Always();

// The owner is there if one of these arms is active.
export class ByArm implements ImplicitlyCopyable {
    readonly place: PlaceId;
    readonly arms: Run<TypeRow>;

    constructor(place: PlaceId, arms: Run<TypeRow>) {
        this.place = place;
        this.arms = arms;
    }
}

export class ByFlag implements ImplicitlyCopyable {
    readonly flag: FlagId;

    constructor(flag: FlagId) { this.flag = flag; }
}

// A plain release does nothing except to give the storage back.
export class Release implements ImplicitlyCopyable {
    readonly place: PlaceId;
    readonly type: TypeId;
    readonly when: Always | ByArm | ByFlag;
    readonly plain: boolean;

    constructor(place: PlaceId, type: TypeId, when: Always | ByArm | ByFlag, plain: boolean) {
        this.place = place;
        this.type = type;
        this.when = when;
        this.plain = plain;
    }
}

// Two paths acquired the owners in a different order. The first list belongs to the paths that set the flag.
export class Either implements ImplicitlyCopyable {
    readonly flag: FlagId;
    readonly first: Run<ReleaseStep>;
    readonly second: Run<ReleaseStep>;

    constructor(flag: FlagId, first: Run<ReleaseStep>, second: Run<ReleaseStep>) {
        this.flag = flag;
        this.first = first;
        this.second = second;
    }
}

export type ReleaseStep = Release | Either;

// What a scope releases if control goes out of it by this edge. Equal lists are the same run.
export class ScopeExit implements ImplicitlyCopyable {
    readonly scope: ScopeId;
    readonly edge: Edge;
    readonly releases: Run<ReleaseStep>;

    constructor(scope: ScopeId, edge: Edge, releases: Run<ReleaseStep>) {
        this.scope = scope;
        this.edge = edge;
        this.releases = releases;
    }
}

// An edge that waits until a finalizer has run, and the slot that holds its value.
export class Continuation implements ImplicitlyCopyable {
    readonly edge: Edge;
    readonly value: SlotId | null;

    constructor(edge: Edge, value: SlotId | null) {
        this.edge = edge;
        this.value = value;
    }
}

// A place that lives across a suspension.
export class LivePlace implements ImplicitlyCopyable {
    readonly place: PlaceId;
    readonly owner: boolean;

    constructor(place: PlaceId, owner: boolean) {
        this.place = place;
        this.owner = owner;
    }
}
