/** [lld]
 * Owns: Places as paths from a root, whether two of them overlap, and which ones a change reaches. Also used by
 *   `typing/rows/paths` and `instances/members`
 * Excludes: Types and declarations
 */

import { design } from "../design.js";
import { Id } from "../base/identity/id.js";
import { IdList } from "../base/identity/list.js";
import { type borrow, type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../platform/core.js";

class StepForm implements ImplicitlyCopyable {
    readonly label: string;

    constructor(label: string) {
        this.label = label;
    }
    same(other: StepForm): boolean {
        design();
    }
}

export class Region implements ImplicitlyCopyable {
    readonly parent: Id<Region> | null;
    readonly form: StepForm;
    readonly label: uint32;
    readonly member: uint32;
    readonly root: uint32;
    readonly depth: uint32;
    readonly uncertain: boolean;
    readonly loose: boolean;

    constructor(form: StepForm, label: uint32, member: uint32, parent: Id<Region> | null, over: Region | null) {
        design();
    }

    field(): boolean {
        design();
    }

    refers(): boolean {
        design();
    }

    inside(): boolean {
        design();
    }

    whole(): Id<Region> | null {
        design();
    }
}

export type RegionId = Id<Region>;

export class Reach {
    readonly places: IdList<Region>;
    readonly work: uint32;

    constructor(places: owned<IdList<Region>>, work: uint32) {
        design();
    }
}

export class Regions {
    constructor() {
        design();
    }

    at(id: RegionId): borrow<Region, this> {
        design();
    }
    firstBelow(id: RegionId): RegionId | null {
        design();
    }
    next(id: RegionId): RegionId | null {
        design();
    }

    rootAt(number: uint32): RegionId | null {
        design();
    }

    root(this: mut<Regions>, number: uint32): RegionId {
        design();
    }

    field(this: mut<Regions>, parent: RegionId, position: uint32): RegionId {
        design();
    }

    part(this: mut<Regions>, parent: RegionId, member: uint32, position: uint32): RegionId {
        design();
    }

    shared(this: mut<Regions>, parent: RegionId, name: uint32): RegionId {
        design();
    }

    cover(this: mut<Regions>, shared: RegionId, member: uint32, position: uint32 | null): void {
        design();
    }

    element(this: mut<Regions>, parent: RegionId, index: uint32 | null): RegionId {
        design();
    }

    target(this: mut<Regions>, parent: RegionId): RegionId {
        design();
    }

    half(this: mut<Regions>, parent: RegionId, split: uint32, second: boolean): RegionId {
        design();
    }

    inner(this: mut<Regions>, parent: RegionId, label: uint32): RegionId {
        design();
    }

    overlaps(left: RegionId, right: RegionId): boolean {
        design();
    }

    base(id: RegionId): RegionId {
        design();
    }

    common(left: RegionId, right: RegionId): RegionId | null {
        design();
    }

    changed(place: RegionId, contents: boolean): Reach {
        design();
    }

    behind(inner: RegionId, outer: RegionId): boolean {
        design();
    }

    reaches(inner: RegionId, outer: RegionId): boolean {
        design();
    }

    within(inner: RegionId, outer: RegionId): boolean {
        design();
    }
}
