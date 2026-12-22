import { Arena } from "../base/arena.js";
import { Id } from "../base/id.js";
import { PairIndex } from "../base/pair-index.js";
import { Uint32Vector } from "../base/uint32-vector.js";
import type { ImplicitlyCopyable, mut, uint32 } from "../platform/core.js";

class StepKind implements ImplicitlyCopyable {
    readonly label: string;

    constructor(label: string) { this.label = label; }
    same(other: StepKind): boolean { return this.label === other.label; }
}

const rootStep = new StepKind("root");
const fieldStep = new StepKind("field");
const elementStep = new StepKind("element");
// An element whose index is not known.
const someStep = new StepKind("some");
const targetStep = new StepKind("target");

// A place: a root and a path of steps. Each one is stored once, so equal places have the same id.
export class Region implements ImplicitlyCopyable {
    readonly parent: Id<Region> | null;
    readonly kind: StepKind;
    // The number of the root, the position of the field or the index of the element.
    readonly label: uint32;
    readonly root: uint32;
    readonly depth: uint32;
    // An index on the way is not known, so it can be one of several places.
    readonly uncertain: boolean;

    constructor(parent: Id<Region> | null, kind: StepKind, label: uint32, root: uint32, depth: uint32, uncertain: boolean) {
        this.parent = parent;
        this.kind = kind;
        this.label = label;
        this.root = root;
        this.depth = depth;
        this.uncertain = uncertain;
    }

    // The place is what a loan refers to.
    refers(): boolean { return this.kind.same(targetStep); }
}

export type RegionId = Id<Region>;

// The places that somebody has asked for.
export class Regions {
    private rows: Arena<Region>;
    private roots: PairIndex;
    private fields: PairIndex;
    private elements: PairIndex;
    // What a region refers to has the key 0, its unknown element the key 1.
    private others: PairIndex;
    // One more than the first region below each one, and than the next one below the same region. Zero ends the list.
    private below: Uint32Vector;
    private rest: Uint32Vector;

    constructor() {
        this.rows = new Arena<Region>();
        this.roots = new PairIndex();
        this.fields = new PairIndex();
        this.elements = new PairIndex();
        this.others = new PairIndex();
        this.below = new Uint32Vector(0xffff_ffff);
        this.rest = new Uint32Vector(0xffff_ffff);
    }

    count(): uint32 { return this.rows.count(); }
    at(id: RegionId): Region { return this.rows.at(id); }
    firstBelow(id: RegionId): RegionId | null { return listed(this.below.at(id.position)); }
    next(id: RegionId): RegionId | null { return listed(this.rest.at(id.position)); }

    root(this: mut<Regions>, number: uint32): RegionId {
        const next = this.rows.count();
        const known = this.roots.insert(number, 0, next);
        if (known !== null) return new Id<Region>(known);
        this.below.append(0);
        this.rest.append(0);
        return this.rows.add(new Region(null, rootStep, number, number, 0, false));
    }

    field(this: mut<Regions>, parent: RegionId, position: uint32): RegionId {
        const next = this.rows.count();
        const known = this.fields.insert(parent.position, position, next);
        return known === null ? this.add(parent, fieldStep, position) : new Id<Region>(known);
    }

    element(this: mut<Regions>, parent: RegionId, index: uint32 | null): RegionId {
        const next = this.rows.count();
        const known = index === null ? this.others.insert(parent.position, 1, next)
            : this.elements.insert(parent.position, index, next);
        if (known !== null) return new Id<Region>(known);
        return index === null ? this.add(parent, someStep, 0) : this.add(parent, elementStep, index);
    }

    // What the loan in this region refers to. It is no part of the storage of the region.
    target(this: mut<Regions>, parent: RegionId): RegionId {
        const next = this.rows.count();
        const known = this.others.insert(parent.position, 0, next);
        return known === null ? this.add(parent, targetStep, 0) : new Id<Region>(known);
    }

    private add(this: mut<Regions>, parent: RegionId, kind: StepKind, label: uint32): RegionId {
        const over = this.rows.at(parent);
        const row = new Region(parent, kind, label, over.root, over.depth + 1, over.uncertain || kind.same(someStep));
        const first = this.below.at(parent.position);
        this.below.append(0);
        this.rest.append(first);
        const id = this.rows.add(row);
        this.below.replace(parent.position, id.position + 1);
        return id;
    }

    // The part of the path with this length. Null if that leaves storage behind a loan.
    private cut(id: RegionId, depth: uint32): RegionId | null {
        let at = id;
        while (true) {
            const row = this.at(at);
            if (row.depth <= depth || row.parent === null) return at;
            if (row.kind.same(targetStep)) return null;
            at = row.parent;
        }
    }

    // Whether the two can have storage in common. Two parts of one place are apart if one step is proved different.
    overlaps(left: RegionId, right: RegionId): boolean {
        if (this.at(left).root !== this.at(right).root) return false;
        let first = this.cut(left, this.at(right).depth);
        let second = this.cut(right, this.at(left).depth);
        while (first !== null && second !== null) {
            if (first.same(second)) return true;
            const one = this.at(first);
            const other = this.at(second);
            if (apart(one, other)) return false;
            first = one.parent;
            second = other.parent;
        }
        return false;
    }

    // Whether the storage of the first one is a part of the second one, or the same.
    within(inner: RegionId, outer: RegionId): boolean {
        const part = this.cut(inner, this.at(outer).depth);
        return part !== null && part.same(outer);
    }
}

function apart(one: Region, other: Region): boolean {
    if (one.kind.same(other.kind)) return one.label !== other.label;
    const elements = (one.kind.same(elementStep) || one.kind.same(someStep))
        && (other.kind.same(elementStep) || other.kind.same(someStep));
    return !elements;
}

function listed(entry: uint32): RegionId | null { return entry === 0 ? null : new Id<Region>(entry - 1); }
