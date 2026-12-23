import type { SetId } from "../base/id-sets.js";
import type { Region, RegionId } from "../flow/regions.js";
import type { ImplicitlyCopyable } from "../platform/core.js";
import type { TypeId } from "../types/type-rows.js";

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

    // Whether the loan does not allow it. A change inside of a place does not touch who holds it or only looks for it.
    ends(loan: Access, deeper: boolean, inside: boolean): boolean {
        if (loan.pins) return this.changes && this.whole && !inside;
        if (this.shallow) return loan.changes && !deeper;
        return this.changes || loan.changes;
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

    constructor(through: SetId<Region>, needs: SetId<Region>, view: TypeId | null) {
        this.through = through;
        this.needs = needs;
        this.view = view;
    }

    // The same way to a place inside.
    seen(view: TypeId | null): Way { return new Way(this.through, this.needs, view); }

    same(other: Way): boolean {
        const first = this.view;
        const second = other.view;
        const alike = first === null || second === null ? first === null && second === null : first.same(second);
        return alike && this.through.same(other.through) && this.needs.same(other.needs);
    }
}

// Every loan in these cells is needed.
export function by(cells: SetId<Region>): Way { return new Way(cells, cells, null); }

// A place that an operation reaches.
export class Reached implements ImplicitlyCopyable {
    readonly region: RegionId;
    readonly way: Way;

    constructor(region: RegionId, way: Way) {
        this.region = region;
        this.way = way;
    }

    same(other: Reached): boolean { return this.region.same(other.region) && this.way.same(other.way); }
}

// One thing that a loan depends on.
export class Entry implements ImplicitlyCopyable {
    readonly region: RegionId;
    readonly access: Access;
    readonly way: Way;

    constructor(region: RegionId, access: Access, way: Way) {
        this.region = region;
        this.access = access;
        this.way = way;
    }
}
