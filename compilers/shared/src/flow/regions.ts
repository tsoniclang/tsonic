import { Arena } from "../base/identity/arena.js";
import { Id } from "../base/identity/id.js";
import { IdList } from "../base/identity/list.js";
import { PairIndex } from "../base/identity/pair-index.js";
import { Uint32Vector } from "../base/identity/uint32-vector.js";
import { type borrow, type ImplicitlyCopyable, move, type mut, type owned, type uint32 } from "../platform/core.js";

class StepForm implements ImplicitlyCopyable {
    readonly label: string;

    constructor(label: string) {
        this.label = label;
    }
    same(other: StepForm): boolean {
        return this.label === other.label;
    }
}

const rootStep = new StepForm("root");
const fieldStep = new StepForm("field");
// A field that several members of a union have under one name.
const sharedStep = new StepForm("shared");
const elementStep = new StepForm("element");
// An element whose index is not known.
const someStep = new StepForm("some");
const targetStep = new StepForm("target");
// One of the two parts that a split makes of the elements in a region.
const halfStep = new StepForm("half");
// A place at an unknown depth in a region.
const insideStep = new StepForm("inside");

// A place: a root and a path of steps. Each one is stored once, so equal places have the same id.
export class Region implements ImplicitlyCopyable {
    readonly parent: Id<Region> | null;
    readonly form: StepForm;
    // The number of the root, the position of the field, the number of its name, the index of the element, twice the number
    // of the split, with one more for its second half, or one more than the type of a place inside. Zero if that is not known.
    readonly label: uint32;
    // One more than the type of the member of a union that has the field. Zero if there is no union, or if it is not known.
    readonly member: uint32;
    readonly root: uint32;
    // A half and a place inside have the depth of their whole, so an element of it is compared with an element of the whole.
    readonly depth: uint32;
    // An index on the way is not known, so it can be one of several places.
    readonly uncertain: boolean;
    // It is a place inside of its region, or a half of one.
    readonly loose: boolean;

    // `over` is the row of the parent.
    constructor(form: StepForm, label: uint32, member: uint32, parent: Id<Region> | null, over: Region | null) {
        this.parent = parent;
        this.member = member;
        this.form = form;
        this.label = label;
        this.root = over === null ? label : over.root;
        this.depth = over === null ? 0 : form.same(halfStep) || form.same(insideStep) ? over.depth : over.depth + 1;
        this.uncertain = form.same(someStep) || form.same(insideStep) || (over !== null && over.uncertain);
        this.loose = form.same(insideStep) || (form.same(halfStep) && over !== null && over.loose);
    }

    field(): boolean {
        return this.form.same(fieldStep);
    }

    // The place is what a loan refers to.
    refers(): boolean {
        return this.form.same(targetStep);
    }

    // The place is somewhere inside of its region, and not a half.
    inside(): boolean {
        return this.form.same(insideStep);
    }

    // The region that has the half, or the place inside. Null for any other place.
    whole(): Id<Region> | null {
        return this.form.same(halfStep) || this.form.same(insideStep) ? this.parent : null;
    }
}

export type RegionId = Id<Region>;

const unknownPosition: uint32 = 0xffff_ffff;

// The places whose facts a change ends, and the work to find them.
export class Reach {
    readonly places: IdList<Region>;
    readonly work: uint32;

    constructor(places: owned<IdList<Region>>, work: uint32) {
        this.places = move(places);
        this.work = work;
    }
}

// The places that somebody has asked for.
export class Regions {
    private rows: Arena<Region>;
    private roots: PairIndex;
    private fields: PairIndex;
    private elements: PairIndex;
    // What a region refers to has the key 0, its unknown element the key 1, and the shared field with the name `n` the key n + 2.
    private others: PairIndex;
    private halves: PairIndex;
    private insides: PairIndex;
    // The fields of members of a union: by the region of the union, and the number of the member and the position.
    private parts: PairIndex;
    private members: PairIndex;
    // For each shared field one more than each position that it can have. Zero if one is not known.
    private covered: PairIndex;
    // Parents at which the same storage may have two different projection ids.
    private alternatives: PairIndex;
    // For each shared field the numbers of its members and positions.
    private exact: PairIndex;
    // One more than the first region below each one, and than the next one below the same region. Zero ends the list.
    private below: Uint32Vector;
    private rest: Uint32Vector;

    constructor() {
        this.rows = new Arena<Region>();
        this.roots = new PairIndex();
        this.fields = new PairIndex();
        this.elements = new PairIndex();
        this.others = new PairIndex();
        this.halves = new PairIndex();
        this.insides = new PairIndex();
        this.parts = new PairIndex();
        this.members = new PairIndex();
        this.covered = new PairIndex();
        this.alternatives = new PairIndex();
        this.exact = new PairIndex();
        this.below = new Uint32Vector(0xffff_ffff);
        this.rest = new Uint32Vector(0xffff_ffff);
    }

    at(id: RegionId): borrow<Region, this> {
        return this.rows.at(id);
    }
    firstBelow(id: RegionId): RegionId | null {
        return listed(this.below.at(id.position));
    }
    next(id: RegionId): RegionId | null {
        return listed(this.rest.at(id.position));
    }

    rootAt(number: uint32): RegionId | null {
        const known = this.roots.lookup(number, 0);
        return known === null ? null : new Id<Region>(known);
    }

    root(this: mut<Regions>, number: uint32): RegionId {
        const next = this.rows.count();
        const known = this.roots.insert(number, 0, next);
        if (known !== null) {
            return new Id<Region>(known);
        }
        this.below.append(0);
        this.rest.append(0);
        return this.rows.add(new Region(rootStep, number, 0, null, null));
    }

    field(this: mut<Regions>, parent: RegionId, position: uint32): RegionId {
        const next = this.rows.count();
        const known = this.fields.insert(parent.position, position, next);
        return known === null ? this.add(parent, fieldStep, position, 0) : new Id<Region>(known);
    }

    private numbered(this: mut<Regions>, member: uint32, position: uint32): uint32 {
        const next = this.members.count();
        return this.members.insert(member, position, next) ?? next;
    }

    // The field at this position in one member of the union in the parent. Another member can have another field there.
    part(this: mut<Regions>, parent: RegionId, member: uint32, position: uint32): RegionId {
        const next = this.rows.count();
        const number = this.numbered(member + 1, position);
        const known = this.parts.insert(parent.position, number, next);
        return known === null ? this.add(parent, fieldStep, position, member + 1) : new Id<Region>(known);
    }

    // The field with this name in the member of the union that is active.
    shared(this: mut<Regions>, parent: RegionId, name: uint32): RegionId {
        const next = this.rows.count();
        const known = this.others.insert(parent.position, name + 2, next);
        return known === null ? this.add(parent, sharedStep, name, 0) : new Id<Region>(known);
    }

    // The shared field is at this position in one of the members. Null if only an instance knows it.
    cover(this: mut<Regions>, shared: RegionId, member: uint32, position: uint32 | null): void {
        const number = this.numbered(member + 1, position ?? unknownPosition);
        this.exact.insert(shared.position, number, 0);
        this.covered.insert(shared.position, position === null ? 0 : position + 1, 0);
    }

    element(this: mut<Regions>, parent: RegionId, index: uint32 | null): RegionId {
        const next = this.rows.count();
        const known =
            index === null
                ? this.others.insert(parent.position, 1, next)
                : this.elements.insert(parent.position, index, next);
        if (known !== null) {
            return new Id<Region>(known);
        }
        return index === null ? this.add(parent, someStep, 0, 0) : this.add(parent, elementStep, index, 0);
    }

    // What the loan in this region refers to. It is no part of the storage of the region.
    target(this: mut<Regions>, parent: RegionId): RegionId {
        const next = this.rows.count();
        const known = this.others.insert(parent.position, 0, next);
        return known === null ? this.add(parent, targetStep, 0, 0) : new Id<Region>(known);
    }

    half(this: mut<Regions>, parent: RegionId, split: uint32, second: boolean): RegionId {
        const side: uint32 = second ? 1 : 0;
        const label = split * 2 + side;
        const next = this.rows.count();
        const known = this.halves.insert(parent.position, label, next);
        return known === null ? this.add(parent, halfStep, label, 0) : new Id<Region>(known);
    }

    // A place somewhere in the parent. The label is one more than its type, or zero.
    inner(this: mut<Regions>, parent: RegionId, label: uint32): RegionId {
        const next = this.rows.count();
        const known = this.insides.insert(parent.position, label, next);
        return known === null ? this.add(parent, insideStep, label, 0) : new Id<Region>(known);
    }

    private add(this: mut<Regions>, parent: RegionId, form: StepForm, label: uint32, member: uint32): RegionId {
        if (form.same(sharedStep) || form.same(someStep) || form.same(insideStep) || member !== 0) {
            this.alternatives.insert(parent.position, 0, 0);
        }
        const over = this.rows.at(parent);
        const row = new Region(form, label, member, parent, over);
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
            if (row.depth <= depth || row.parent === null) {
                return at;
            }
            if (row.form.same(targetStep)) {
                return null;
            }
            at = row.parent;
        }
    }

    // Whether the two can have storage in common. Two parts of one place are apart if one step is proved different.
    overlaps(left: RegionId, right: RegionId): boolean {
        if (this.at(left).root !== this.at(right).root) {
            return false;
        }
        let first = this.cut(left, this.at(right).depth);
        let second = this.cut(right, this.at(left).depth);
        while (first !== null && second !== null) {
            if (first.same(second)) {
                return true;
            }
            if (this.parted(first, second)) {
                return false;
            }
            first = this.base(first);
            second = this.base(second);
            if (first.same(second)) {
                return true;
            }
            const one = this.at(first);
            const other = this.at(second);
            if (apart(one, other) && !this.meets(first, second)) {
                return false;
            }
            first = one.parent;
            second = other.parent;
        }
        return false;
    }

    // The region around all halves, and around a place inside.
    base(id: RegionId): RegionId {
        let at = id;
        while (true) {
            const whole = this.at(at).whole();
            if (whole === null) {
                return at;
            }
            at = whole;
        }
    }

    // Whether the first one is the second one or a half somewhere in it.
    private halfOf(inner: RegionId, outer: RegionId): boolean {
        let at: RegionId | null = inner;
        while (at !== null) {
            if (at.same(outer)) {
                return true;
            }
            at = this.at(at).whole();
        }
        return false;
    }

    // Whether the two lie in the two halves of the same split.
    private parted(left: RegionId, right: RegionId): boolean {
        let at = left;
        while (true) {
            const row = this.at(at);
            const whole = row.whole();
            if (whole === null) {
                return false;
            }
            const label = row.label % 2 === 0 ? row.label + 1 : row.label - 1;
            const other = row.inside() ? null : this.halves.lookup(whole.position, label);
            if (other !== null && this.halfOf(right, new Id<Region>(other))) {
                return true;
            }
            at = whole;
        }
    }

    // The smallest half that has both, or the region around their halves. Null if they are not in the same one.
    common(left: RegionId, right: RegionId): RegionId | null {
        let at: RegionId | null = left;
        while (at !== null) {
            if (this.halfOf(right, at)) {
                return at;
            }
            at = this.at(at).whole();
        }
        return null;
    }

    // Whether one is a shared field and the other one a field that it can be.
    private meets(one: RegionId, other: RegionId): boolean {
        const first = this.at(one);
        const second = this.at(other);
        if (first.form.same(sharedStep) && second.form.same(fieldStep)) {
            return this.covers(one, second);
        }
        return first.form.same(fieldStep) && second.form.same(sharedStep) && this.covers(other, first);
    }

    // Two members can have different fields at one position, so the position alone decides only if the member is not known.
    private covers(shared: RegionId, field: Region): boolean {
        if (field.member !== 0) {
            return this.lists(shared, field.member, field.label) || this.lists(shared, field.member, unknownPosition);
        }
        return (
            this.covered.lookup(shared.position, 0) !== null ||
            this.covered.lookup(shared.position, field.label + 1) !== null
        );
    }

    private lists(shared: RegionId, member: uint32, position: uint32): boolean {
        const number = this.members.lookup(member, position);
        return number !== null && this.exact.lookup(shared.position, number) !== null;
    }

    // A known index can also invalidate a test through an unknown one.
    // Concrete member fields and fields common to a union have the same issue.
    private anchor(place: RegionId): RegionId {
        if (this.alternatives.count() === 0) {
            return place;
        }
        let root = place;
        let at = place;
        while (true) {
            const parent = this.at(at).parent;
            if (parent === null) {
                return root;
            }
            if (this.alternatives.lookup(parent.position, 0) !== null) {
                root = parent;
            }
            at = parent;
        }
    }

    // Compare at the affected depth. Once a path matches, invalidating it
    // invalidates all facts reached through it, even behind a dereference.
    changed(place: RegionId, contents: boolean): Reach {
        const destination = this.at(place);
        let found = new IdList<Region>();
        let pending = new IdList<Region>();
        const anchor = this.anchor(place);
        const compare = !anchor.same(place);
        let work: uint32 = 0;
        pending.append(anchor);
        while (pending.count() !== 0) {
            const current = pending.pop();
            const depth = this.at(current).depth;
            work += 1;
            if (compare && depth === destination.depth) {
                work += depth;
                if (!this.overlaps(place, current)) {
                    continue;
                }
            }
            if (depth > destination.depth || (!contents && depth === destination.depth)) {
                found.append(current);
            }
            let child = this.firstBelow(current);
            while (child !== null) {
                pending.append(child);
                child = this.next(child);
            }
        }
        return new Reach(move(found), work);
    }

    // The same, but also for what the loans inside of the second one refer to.
    behind(inner: RegionId, outer: RegionId): boolean {
        const depth = this.at(outer).depth;
        let at = inner;
        while (true) {
            const row = this.at(at);
            if (row.depth <= depth || row.parent === null) {
                return this.halfOf(at, outer);
            }
            at = row.parent;
        }
    }

    // Whether the two can have storage in common, and the second one does not lie deeper than the first one. The depth alone
    // says nothing about places of different storage, and a place inside of a region can lie deeper than the region.
    reaches(inner: RegionId, outer: RegionId): boolean {
        return (this.at(inner).depth >= this.at(outer).depth || this.at(inner).loose) && this.overlaps(inner, outer);
    }

    // Whether the storage of the first one is a part of the second one, or the same.
    within(inner: RegionId, outer: RegionId): boolean {
        const part = this.cut(inner, this.at(outer).depth);
        return part !== null && this.halfOf(part, outer);
    }
}

function apart(one: Region, other: Region): boolean {
    if (one.form.same(other.form)) {
        return one.label !== other.label || (one.member !== other.member && one.member !== 0 && other.member !== 0);
    }
    const elements =
        (one.form.same(elementStep) || one.form.same(someStep)) &&
        (other.form.same(elementStep) || other.form.same(someStep));
    return !elements;
}

function listed(entry: uint32): RegionId | null {
    return entry === 0 ? null : new Id<Region>(entry - 1);
}
