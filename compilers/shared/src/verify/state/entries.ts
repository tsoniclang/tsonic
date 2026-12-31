import type { OperationId } from "../../core/operations/operation.js";
import { noMembers, type SetId } from "../../base/identity/sets.js";
import type { Region, RegionId } from "../../flow/regions.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import type { ImplicitlyCopyable, mut, uint32 } from "../../platform/core.js";
import type { PassingMode, TypeId } from "../../types/rows/type-rows.js";

// A loan from this input was present at this wait. Its grant is the
// entry with which the observation was interned.
export class Crossing implements ImplicitlyCopyable {
    readonly cut: OperationId;
    readonly input: uint32;

    constructor(cut: OperationId, input: uint32) {
        this.cut = cut;
        this.input = input;
    }
}

export class Access implements ImplicitlyCopyable {
    readonly changes: boolean;
    // It holds the place and does not read what is inside.
    readonly pins: boolean;
    // A closure holds the loan, and its release uses it.
    readonly cleans: boolean;

    constructor(changes: boolean, pins: boolean, cleans: boolean) {
        this.changes = changes;
        this.pins = pins;
        this.cleans = cleans;
    }
}

// What an operation does with a place.
export class Touch implements ImplicitlyCopyable {
    readonly changes: boolean;
    // Whether it concerns a loan that was made through the place. That is not so for a place on the way.
    readonly whole: boolean;
    // It reads which place this is, and nothing inside.
    readonly shallow: boolean;

    constructor(changes: boolean, whole: boolean, shallow: boolean) {
        this.changes = changes;
        this.whole = whole;
        this.shallow = shallow;
    }
}

// How a place was reached.
export class Way implements ImplicitlyCopyable {
    // The cells of all loans on the way.
    readonly through: SetId<Region>;
    // Those that must not be broken when the loan is used.
    readonly needs: SetId<Region>;
    // The arms that the place has while the loan can be used. Null if that can be any arm.
    readonly view: TypeId | null;

    // Invalidating any part of the original shared loan breaks its projection.
    readonly extent: RegionId | null;

    // Only the contents of the cell can change through this path.
    readonly readBacking: boolean;

    constructor(
        through: SetId<Region>,
        needs: SetId<Region>,
        view: TypeId | null,
        extent: RegionId | null,
        readBacking: boolean,
    ) {
        this.through = through;
        this.needs = needs;
        this.view = view;
        this.extent = extent;
        this.readBacking = readBacking;
    }

    // The same way to a place inside.
    seen(view: TypeId | null): Way {
        return new Way(this.through, this.needs, view, this.extent, this.readBacking);
    }

    same(other: Way): boolean {
        const first = this.view;
        const second = other.view;
        const alike = first === null || second === null ? first === null && second === null : first.same(second);
        const left = this.extent;
        const right = other.extent;
        const sameExtent = left === null ? right === null : right !== null && left.same(right);
        return (
            this.readBacking === other.readBacking &&
            alike &&
            sameExtent &&
            this.through.same(other.through) &&
            this.needs.same(other.needs)
        );
    }
}

// Every loan in these cells is needed.
export function by(cells: SetId<Region>): Way {
    return new Way(cells, cells, null, null, false);
}

// A place that an operation reaches.
export class Reached implements ImplicitlyCopyable {
    readonly region: RegionId;
    readonly way: Way;

    constructor(region: RegionId, way: Way) {
        this.region = region;
        this.way = way;
    }

    same(other: Reached): boolean {
        return this.region.same(other.region) && this.way.same(other.way);
    }
}

// All ends of a place and the loans crossed to reach them.
export class Reach {
    ends: List<Reached>;
    // The loans on the way, each at its own place.
    crossed: List<Reached>;
    type: TypeId;
    // Whether the place is a loan itself.
    content: PassingMode;
    // The last loan on the way is as the caller has given it.
    unchanged: boolean;

    constructor(start: RegionId, type: TypeId, content: PassingMode) {
        this.ends = createList<Reached>();
        this.crossed = createList<Reached>();
        this.type = type;
        this.content = content;
        this.unchanged = true;
        appendRow(this.ends, new Reached(start, by(noMembers<Region>())));
    }

    direct(): boolean {
        return rowCount(this.crossed) === 0;
    }
}

export function addEnd(ends: mut<List<Reached>>, row: Reached): void {
    for (let position: uint32 = 0; position < rowCount(ends); position += 1) {
        if (rowAt(ends, position).same(row)) {
            return;
        }
    }
    appendRow(ends, row);
}

// An incoming grant has its cell as origin. A local grant has an operation.
// A transfer retains that identity while changing the holder.
export class Status implements ImplicitlyCopyable {
    readonly grant: OperationId | null;
    readonly cut: OperationId | null;
    readonly suspended: boolean;

    constructor(grant: OperationId | null, cut: OperationId | null, suspended: boolean) {
        this.grant = grant;
        this.cut = cut;
        this.suspended = suspended;
    }

    broken(by: OperationId): Status {
        return this.cut === null ? new Status(this.grant, by, false) : this;
    }

    waiting(suspended: boolean): Status {
        return this.cut === null ? new Status(this.grant, null, suspended) : this;
    }
}

export function supplied(): Status {
    return new Status(null, null, false);
}
export function granted(by: OperationId): Status {
    return new Status(by, null, false);
}

// One simultaneous observation of a right, including its parent demand.
export class Entry implements ImplicitlyCopyable {
    readonly region: RegionId;
    readonly access: Access;
    readonly way: Way;
    readonly status: Status;

    constructor(region: RegionId, access: Access, way: Way, status: Status) {
        this.region = region;
        this.access = access;
        this.way = way;
        this.status = status;
    }

    changed(status: Status): Entry {
        return new Entry(this.region, this.access, this.way, status);
    }

    cleaning(): Entry {
        const access = new Access(this.access.changes, this.access.pins, true);
        return new Entry(this.region, access, this.way, this.status);
    }
}
