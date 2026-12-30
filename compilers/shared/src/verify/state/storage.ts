import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { TextIndex } from "../../base/text/text-index.js";
import { Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import type { Body } from "../../core/bodies/body.js";
import type { FieldStep, Place, SharedStep } from "../../core/storage/place.js";
import { CaptureSlot, InputSlot, type Slot, type SlotId } from "../../core/storage/slot.js";
import { type Region, type RegionId, Regions } from "../../flow/regions.js";
import { type borrow, Error, is, move, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import type { TypeId, TypeRow } from "../../types/rows/type-rows.js";
import type { Evidence, Placing } from "./evidence.js";

// The regions of one body. The number of a root is the position of its slot.
export class Storage {
    private readonly body: borrow<Body, body>;
    readonly evidence: borrow<Evidence, evidence>;
    regions: Regions;
    // One more than the type of each region, or zero if nobody has gone there.
    private types: Uint32Vector;
    // One more than the type of what the loan in each region refers to, or zero.
    private lent: Uint32Vector;
    // One more than the array or the union around each region that holds all its loans, or zero.
    private holders: Uint32Vector;
    // One for each region in storage that can be there after every loan.
    private lasting: Uint32Vector;
    // Where a place of one type can be in another one: one more than each type, and the answers.
    private places: PairIndex;
    private placings: List<Placing>;
    // What the answers have cost since somebody has asked.
    work: uint32;
    // One more than the first and the last region of each slot that holds a loan, and for each such region one more than the
    // next one. Zero ends the list.
    private firsts: Uint32Vector;
    private lasts: Uint32Vector;
    private nexts: Uint32Vector;
    // One if the region is in that list.
    private listed: Uint32Vector;
    // One for each slot whose value has no loan.
    private plain: Uint32Vector;
    // One more than the region of each slot, or zero.
    private slots: Uint32Vector;
    // The names of shared fields.
    private names: TextIndex;
    private jobs: RegionId | null;
    // An explicit comparison may observe a prefix of a recursive path.
    private readonly tested: uint32;

    constructor(body: Body, evidence: Evidence) {
        this.body = body;
        this.evidence = evidence;
        this.regions = new Regions();
        this.types = new Uint32Vector(0xffff_ffff);
        this.lent = new Uint32Vector(0xffff_ffff);
        this.holders = new Uint32Vector(0xffff_ffff);
        this.lasting = new Uint32Vector(0xffff_ffff);
        this.places = new PairIndex();
        this.placings = createList<Placing>();
        this.work = 0;
        this.firsts = zeros(body.rows.slots.count());
        this.lasts = zeros(body.rows.slots.count());
        this.nexts = new Uint32Vector(0xffff_ffff);
        this.plain = new Uint32Vector(body.rows.slots.count());
        this.listed = new Uint32Vector(0xffff_ffff);
        this.slots = zeros(body.rows.slots.count());
        this.names = new TextIndex(0xffff_fff0);
        let tested: uint32 = 0;
        for (let i: uint32 = 0; i < body.rows.places.count(); i += 1) {
            const count = body.rows.places.at(new Id<Place>(i)).steps.count;
            if (count > tested) {
                tested = count;
            }
        }
        this.tested = tested;
        this.jobs = null;
        for (let position: uint32 = 0; position < body.rows.slots.count(); position += 1) {
            const slot: Slot = body.rows.slots.at(new Id<Slot>(position));
            this.plain.append(slot.content.owned() && evidence.loanCount(slot.type) === 0 ? 1 : 0);
        }
    }

    private keep(
        this: mut<Storage>,
        region: RegionId,
        type: TypeId | null,
        holder: uint32,
        lasting: boolean,
    ): RegionId {
        if (region.position === this.types.count()) {
            this.types.append(0);
            this.lent.append(0);
            this.holders.append(holder);
            this.lasting.append(lasting ? 1 : 0);
            this.listed.append(0);
            this.nexts.append(0);
        }
        if (type !== null && this.types.at(region.position) === 0) {
            this.types.replace(region.position, type.position + 1);
        }
        return region;
    }

    // Whether the slot is not a loan and its value has none.
    bare(id: SlotId): boolean {
        return this.plain.at(id.position) !== 0;
    }

    slot(this: mut<Storage>, id: SlotId): RegionId {
        const known = this.slots.at(id.position);
        if (known !== 0) {
            return new Id<Region>(known - 1);
        }
        const region = this.regions.root(id.position);
        this.slots.replace(id.position, region.position + 1);
        const slot: Slot = this.body.rows.slots.at(id);
        if (slot.content.owned()) {
            return this.keep(region, slot.type, 0, false);
        }
        this.keep(region, null, 0, false);
        return this.refer(region, slot.type);
    }

    // One cell in the group holds the union of the job loans on this path.
    // It belongs to the body, outside all loop and branch scopes. It is
    // distinct from the receiver loan and cannot be read through the token.
    joined(this: mut<Storage>, token: SlotId): RegionId {
        if (this.jobs !== null) {
            return this.jobs;
        }
        const root = this.slot(token);
        const cell = this.regions.field(root, 0);
        this.jobs = cell;
        return this.keep(cell, null, 0, false);
    }

    untilJoin(cell: RegionId): boolean {
        return this.jobs !== null && cell.same(this.jobs);
    }

    // The region holds a loan of a value of this type.
    private refer(this: mut<Storage>, region: RegionId, type: TypeId): RegionId {
        this.lent.replace(region.position, type.position + 1);
        return region;
    }

    // Null if several types are possible.
    typeOf(region: RegionId): TypeId | null {
        const type = this.types.at(region.position);
        return type === 0 ? null : this.typeAt(type - 1);
    }

    // The holder of the loans below this region, if it is an array, a union or a part of one.
    private inside(region: RegionId, element: boolean): uint32 {
        const holder = this.holders.at(region.position);
        if (holder !== 0) {
            return holder;
        }
        return element || this.fieldCount(region) === 0 ? region.position + 1 : 0;
    }

    private fieldCount(region: RegionId): uint32 {
        const type = this.types.at(region.position);
        if (type === 0) {
            throw new Error("A place without a type");
        }
        return this.evidence.fieldCount(this.typeAt(type - 1));
    }

    private typeAt(position: uint32): TypeId {
        return new Id<TypeRow>(position);
    }

    // Whether the place is in an object with identity or in shared storage.
    stays(region: RegionId): boolean {
        return this.lasting.at(region.position) !== 0;
    }

    // The same for what is in the region. Its type is the one that has the step, if that is known.
    private staysIn(region: RegionId, owner: TypeId | null): boolean {
        return this.stays(region) || (owner !== null && this.evidence.lasting(owner));
    }

    // Where a place that a loan of the type `seen` refers to can be in a value of the type `outer`.
    placing(this: mut<Storage>, outer: TypeId, seen: TypeId | null): Placing {
        const next = rowCount(this.placings);
        const known = this.places.insert(outer.position, seen === null ? 0 : seen.position + 1, next);
        if (known !== null) {
            return rowAt(this.placings, known);
        }
        const found = this.evidence.placing(outer, seen);
        this.work += found.work;
        appendRow(this.placings, found);
        return found;
    }

    // Whether the region is only somewhere inside of another one, and whether its type is not known either.
    loose(region: RegionId): boolean {
        return this.regions.at(region).loose;
    }
    unknown(region: RegionId): boolean {
        return this.regions.at(region).inside() && this.types.at(region.position) === 0;
    }

    // The region that such a place is in.
    around(region: RegionId): RegionId {
        const parent = this.unknown(region) ? this.regions.at(region).parent : null;
        return parent ?? region;
    }

    // The loan has led to a value of this type.
    typed(this: mut<Storage>, region: RegionId, type: TypeId): RegionId {
        if (this.unknown(region)) {
            return this.inner(region, type);
        }
        return this.keep(region, type, 0, false);
    }

    // A place of this type somewhere in the region, or null for any type. It is the region itself if nothing else is possible.
    inner(this: mut<Storage>, region: RegionId, type: TypeId | null): RegionId {
        // All projections within a container or union share its loan position.
        // A projected type alone could also select unrelated sibling cells.
        if (type !== null && this.loose(region)) {
            const seen = this.typeOf(region);
            if (seen !== null && (this.evidence.inside(seen) !== null || this.evidence.armCount(seen) !== 0)) {
                return region;
            }
        }
        const parent = this.regions.at(region).inside() ? this.regions.at(region).parent : null;
        const base = parent ?? region;
        const outer = this.typeOf(base);
        // Without a loan in the place nobody asks whether it stays. Then only a value of the same type can be the region itself.
        const plain = type !== null && this.evidence.loanCount(type) === 0 && (outer === null || !outer.same(type));
        const placing = plain || outer === null ? null : this.placing(outer, type);
        if (type !== null && outer !== null && outer.same(type) && placing !== null && !placing.nested) {
            return base;
        }
        const inner = this.regions.inner(base, type === null ? 0 : type.position + 1);
        const lasting = this.stays(base) || placing === null || placing.lasts;
        return this.keep(inner, type, 0, lasting);
    }

    // `owned` is false if the field is a loan of a value of this type.
    field(this: mut<Storage>, region: RegionId, position: uint32, type: TypeId, owned: boolean): RegionId {
        if (this.loose(region)) {
            return owned ? this.inner(region, type) : region;
        }
        const holder = this.inside(region, false);
        const field = this.regions.field(region, position);
        const lasting = this.staysIn(region, this.typeOf(region));
        if (owned) {
            return this.keep(field, type, holder, lasting);
        }
        this.keep(field, null, holder, lasting);
        return this.refer(field, type);
    }

    // A field below a union belongs to the member that has it.
    part(this: mut<Storage>, region: RegionId, owner: TypeId, step: FieldStep, owned: boolean): RegionId {
        const type = this.typeOf(region);
        if (type === null || type.same(owner) || this.loose(region)) {
            return this.field(region, step.position, step.type, owned);
        }
        const holder = this.inside(region, false);
        const part = this.regions.part(region, owner.position, step.position);
        const lasting = this.staysIn(region, owner);
        if (owned) {
            return this.keep(part, step.type, holder, lasting);
        }
        this.keep(part, null, holder, lasting);
        return this.refer(part, step.type);
    }

    // A field that members of the union in this region have in common. It is a value, never a loan.
    shared(this: mut<Storage>, region: RegionId, step: SharedStep): RegionId {
        if (this.loose(region)) {
            return this.inner(region, step.type);
        }
        const holder = this.inside(region, false);
        const name = this.names.intern(step.name);
        if (name === null) {
            throw new Error("Too many names of fields");
        }
        const shared = this.regions.shared(region, name);
        let lasting = this.stays(region);
        for (let position: uint32 = 0; position < step.fields.count; position += 1) {
            const row = this.body.rows.members.at(this.body.rows.pool.at(step.fields, position));
            this.regions.cover(shared, row.member.position, row.position);
            if (this.evidence.lasting(row.member)) {
                lasting = true;
            }
        }
        return this.keep(shared, step.type, holder, lasting);
    }

    // `owner` is the type that has the element, or the value inside.
    element(this: mut<Storage>, region: RegionId, owner: TypeId, index: uint32 | null, type: TypeId): RegionId {
        if (this.loose(region)) {
            return this.inner(region, type);
        }
        const holder = this.inside(region, true);
        const element = this.regions.element(region, index);
        const lasting = this.staysIn(region, owner);
        return this.keep(element, type, holder, lasting);
    }

    // One of the two parts that a split makes of the elements in the region. Their loans are those of the whole.
    half(this: mut<Storage>, region: RegionId, split: uint32, second: boolean): RegionId {
        const holder = this.inside(region, true);
        const half = this.regions.half(region, split, second);
        const type = this.typeOf(region);
        const lasting = this.stays(region);
        return this.keep(half, type, holder, lasting);
    }

    // What the caller has put into the cell. An array or a union can have loans of several types, so the fields of what
    // they refer to are not told apart.
    target(this: mut<Storage>, cell: RegionId): RegionId {
        const mixed = this.types.at(cell.position) !== 0;
        const target = this.regions.target(cell);
        const type = this.lent.at(cell.position);
        const known = type === 0 ? null : this.typeAt(type - 1);
        return this.keep(target, known, mixed ? target.position + 1 : 0, false);
    }

    // Keep every tested step. Beyond that prefix the same type at the
    // same residual projection represents a cycle, not another field to
    // allocate. A summary cell never proves exactness or disjointness.
    closed(region: RegionId): boolean {
        const row = this.regions.at(region);
        if (row.depth <= this.tested || row.loose) {
            return false;
        }
        const type = this.types.at(region.position);
        if (type === 0 || this.fieldCount(region) === 0) {
            return false;
        }
        let at = row.parent;
        while (at !== null) {
            const outer = this.regions.at(at);
            if (outer.depth < this.tested) {
                break;
            }
            if (this.types.at(at.position) === type) {
                return true;
            }
            at = outer.parent;
        }
        return false;
    }

    // The cell for a loan in this region.
    cell(this: mut<Storage>, region: RegionId): RegionId {
        if (this.loose(region)) {
            throw new Error("A loose region has no unique loan cell");
        }
        const holder = this.holders.at(region.position);
        const cell = holder === 0 ? region : new Id<Region>(holder - 1);
        if (this.listed.at(cell.position) === 0) {
            this.listed.replace(cell.position, 1);
            const root = this.regions.at(cell).root;
            const last = this.lasts.at(root);
            if (last === 0) {
                this.firsts.replace(root, cell.position + 1);
            } else {
                this.nexts.replace(last - 1, cell.position + 1);
            }
            this.lasts.replace(root, cell.position + 1);
        }
        return cell;
    }

    // The array or the union around the region that holds its loans.
    holder(region: RegionId): RegionId | null {
        const holder = this.holders.at(region.position);
        return holder === 0 ? null : new Id<Region>(holder - 1);
    }

    // The promise applies to the whole field and every part stored in it.
    // A dereference leaves the field and refers to separate storage.
    noSource(region: RegionId): boolean {
        let current = region;
        while (true) {
            const row = this.regions.at(current);
            const parent = row.parent;
            if (parent === null || row.refers()) {
                return false;
            }
            if (row.field()) {
                const type = row.member === 0 ? this.typeOf(parent) : this.typeAt(row.member - 1);
                if (
                    type !== null &&
                    row.label < this.evidence.fieldCount(type) &&
                    this.evidence.noSource(type, row.label)
                ) {
                    return true;
                }
            }
            current = parent;
        }
    }

    // Whether a loan that the caller has put into the cell allows a change.
    lends(cell: RegionId): boolean {
        const row = this.regions.at(cell);
        const over = row.parent;
        if (over === null) {
            const slot: Slot = this.body.rows.slots.at(new Id<Slot>(row.root));
            return slot.content.owned() ? this.some(slot.type) : slot.content.mutable();
        }
        const type = this.types.at(over.position);
        if (type === 0 || row.label >= this.fieldCount(over)) {
            return true;
        }
        const field = this.evidence.field(this.typeAt(type - 1), row.label);
        return field.content.owned() ? this.some(field.type) : field.content.mutable();
    }

    // Whether only an instance knows the loans that the caller has put into the cell.
    unsaid(cell: RegionId): boolean {
        if (this.untilJoin(cell)) {
            return true;
        }
        const type = this.typeOf(cell);
        return type !== null && this.evidence.openLoans(type);
    }

    private some(type: TypeId): boolean {
        for (let position: uint32 = 0; position < this.evidence.loanCount(type); position += 1) {
            if (!this.evidence.loan(type, position).access.read()) {
                return true;
            }
        }
        return false;
    }

    // The regions of a slot that hold a loan, in the order in which they came.
    first(root: uint32): RegionId | null {
        return listed(this.firsts.at(root));
    }
    after(cell: RegionId): RegionId | null {
        return listed(this.nexts.at(cell.position));
    }

    // The cell of a loan position in a value of this type.
    position(this: mut<Storage>, value: RegionId, type: TypeId, position: uint32): RegionId {
        let region = value;
        let at = type;
        const depth = this.evidence.loan(type, position).depth;
        for (let step: uint32 = 0; step < depth; step += 1) {
            const place = this.evidence.loanField(type, position, step);
            const field = this.evidence.field(at, place);
            region = this.field(region, place, field.type, field.content.owned());
            at = field.type;
        }
        return this.cell(region);
    }

    // The cells of all loans in a place. There is one for each loan position, or one if the place is a loan itself.
    all(this: mut<Storage>, region: RegionId, type: TypeId, owned: boolean): IdList<Region> {
        let result = new IdList<Region>();
        this.gather(region, type, owned, result);
        return move(result);
    }

    gather(this: mut<Storage>, region: RegionId, type: TypeId, owned: boolean, result: mut<IdList<Region>>): void {
        if (!owned) {
            result.append(this.cell(region));
            return;
        }
        const count = this.evidence.loanCount(type);
        for (let position: uint32 = 0; position < count; position += 1) {
            result.append(this.position(region, type, position));
        }
    }

    ofSlot(this: mut<Storage>, id: SlotId): IdList<Region> {
        const slot: Slot = this.body.rows.slots.at(id);
        const region = this.slot(id);
        return this.all(region, slot.type, slot.content.owned());
    }

    // Whether the caller or the creator of the closure has provided the slot.
    given(root: uint32): boolean {
        const role = this.body.rows.slots.at(new Id<Slot>(root)).role;
        return is<InputSlot | CaptureSlot>(role);
    }

    container(region: RegionId): RegionId | null {
        let at: RegionId | null = region;
        while (at !== null) {
            const row = this.regions.at(at);
            if (row.refers()) {
                return at;
            }
            at = row.parent;
        }
        return null;
    }

    behind(region: RegionId): boolean {
        return this.container(region) !== null;
    }

    // Exactly one place, and not more than that.
    exact(region: RegionId): boolean {
        return !this.regions.at(region).uncertain && this.holders.at(region.position) === 0 && !this.closed(region);
    }
}

function listed(entry: uint32): RegionId | null {
    return entry === 0 ? null : new Id<Region>(entry - 1);
}
