import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import { PairIndex } from "../base/pair-index.js";
import { TextIndex } from "../base/text-index.js";
import { Uint32Vector, zeros } from "../base/uint32-vector.js";
import type { Body } from "../core/body.js";
import type { FieldStep, SharedStep } from "../core/place.js";
import { CaptureSlot, InputSlot, type Slot, type SlotId } from "../core/slot.js";
import { type Region, type RegionId, Regions } from "../flow/regions.js";
import { type borrow, Error, is, move, type mut, type uint32 } from "../platform/core.js";
import type { TypeId, TypeRow } from "../types/type-rows.js";
import type { Evidence } from "./evidence.js";

// An object of the same class for the third time on one path stands for everything below it.
const most: uint32 = 3;

// The regions of one body. The number of a root is the position of its slot.
export class Storage {
    private readonly body: borrow<Body, body>;
    private readonly evidence: borrow<Evidence, evidence>;
    regions: Regions;
    // One more than the type of each region, or zero if nobody has gone there.
    private types: Uint32Vector;
    // One more than the type of what the loan in each region refers to, or zero.
    private lent: Uint32Vector;
    // One more than the array or the union around each region that holds all its loans, or zero.
    private holders: Uint32Vector;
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
    // By the number of a split and a position.
    private halved: PairIndex;

    constructor(body: Body, evidence: Evidence) {
        this.body = body;
        this.evidence = evidence;
        this.regions = new Regions();
        this.types = new Uint32Vector(0xffff_ffff);
        this.lent = new Uint32Vector(0xffff_ffff);
        this.holders = new Uint32Vector(0xffff_ffff);
        this.firsts = zeros(body.rows.slots.count());
        this.lasts = zeros(body.rows.slots.count());
        this.nexts = new Uint32Vector(0xffff_ffff);
        this.plain = new Uint32Vector(body.rows.slots.count());
        this.listed = new Uint32Vector(0xffff_ffff);
        this.slots = zeros(body.rows.slots.count());
        this.names = new TextIndex(0xffff_fff0);
        this.halved = new PairIndex();
        for (let position: uint32 = 0; position < body.rows.slots.count(); position += 1) {
            const slot: Slot = body.rows.slots.at(new Id<Slot>(position));
            this.plain.append(slot.content.owned() && evidence.loanCount(slot.type) === 0 ? 1 : 0);
        }
    }

    private keep(this: mut<Storage>, region: RegionId, type: TypeId | null, holder: uint32): RegionId {
        if (region.position === this.types.count()) {
            this.types.append(0);
            this.lent.append(0);
            this.holders.append(holder);
            this.listed.append(0);
            this.nexts.append(0);
        }
        if (type !== null && this.types.at(region.position) === 0) this.types.replace(region.position, type.position + 1);
        return region;
    }

    // Whether the slot is not a loan and its value has none.
    bare(id: SlotId): boolean { return this.plain.at(id.position) !== 0; }

    slot(this: mut<Storage>, id: SlotId): RegionId {
        const known = this.slots.at(id.position);
        if (known !== 0) return new Id<Region>(known - 1);
        const region = this.regions.root(id.position);
        this.slots.replace(id.position, region.position + 1);
        const slot: Slot = this.body.rows.slots.at(id);
        if (slot.content.owned()) return this.keep(region, slot.type, 0);
        this.keep(region, null, 0);
        return this.refer(region, slot.type);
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
        if (holder !== 0) return holder;
        return element || this.fieldCount(region) === 0 ? region.position + 1 : 0;
    }

    private fieldCount(region: RegionId): uint32 {
        const type = this.types.at(region.position);
        if (type === 0) throw new Error("A place without a type");
        return this.evidence.fieldCount(this.typeAt(type - 1));
    }

    private typeAt(position: uint32): TypeId { return new Id<TypeRow>(position); }

    // `owned` is false if the field is a loan of a value of this type.
    field(this: mut<Storage>, region: RegionId, position: uint32, type: TypeId, owned: boolean): RegionId {
        const holder = this.inside(region, false);
        const field = this.regions.field(region, position);
        if (owned) return this.keep(field, type, holder);
        this.keep(field, null, holder);
        return this.refer(field, type);
    }

    // A field below a union belongs to the member that has it.
    part(this: mut<Storage>, region: RegionId, owner: TypeId, step: FieldStep, owned: boolean): RegionId {
        const type = this.typeOf(region);
        if (type === null || type.same(owner)) return this.field(region, step.position, step.type, owned);
        const holder = this.inside(region, false);
        const part = this.regions.part(region, owner.position, step.position);
        if (owned) return this.keep(part, step.type, holder);
        this.keep(part, null, holder);
        return this.refer(part, step.type);
    }

    // A field that members of the union in this region have in common. It is a value, never a loan.
    shared(this: mut<Storage>, region: RegionId, step: SharedStep): RegionId {
        const holder = this.inside(region, false);
        const name = this.names.intern(step.name);
        if (name === null) throw new Error("Too many names of fields");
        const shared = this.regions.shared(region, name);
        for (let position: uint32 = 0; position < step.fields.count; position += 1) {
            const row = this.body.rows.members.at(this.body.rows.pool.at(step.fields, position));
            this.regions.cover(shared, row.member.position, row.position);
        }
        return this.keep(shared, step.type, holder);
    }

    element(this: mut<Storage>, region: RegionId, index: uint32 | null, type: TypeId): RegionId {
        const holder = this.inside(region, true);
        const element = this.regions.element(region, index);
        return this.keep(element, type, holder);
    }

    // One of the two parts that a split makes of the elements in the region. Their loans are those of the whole.
    half(this: mut<Storage>, region: RegionId, split: uint32, second: boolean): RegionId {
        const holder = this.inside(region, true);
        const root = this.regions.at(region).root;
        let next: uint32 = 0;
        let known = this.divided(split, next);
        while (known !== null && known !== root) {
            next += 1;
            known = this.divided(split, next);
        }
        this.halved.insert(split, next, root);
        const half = this.regions.half(region, split, second);
        const type = this.typeOf(region);
        return this.keep(half, type, holder);
    }

    // The roots of everything that the split has divided, one after the other. Null behind the last one.
    divided(split: uint32, position: uint32): uint32 | null { return this.halved.lookup(split, position); }

    // The place without the steps to the halves that this split has made.
    widened(this: mut<Storage>, region: RegionId, split: uint32): RegionId {
        let path = new IdList<Region>();
        let at: RegionId | null = region;
        let known: uint32 = 0;
        while (at !== null) {
            path.append(at);
            if (this.regions.halved(at, split)) known = path.count();
            at = this.regions.at(at).parent;
        }
        if (known === 0) return region;
        let result = path.at(known);
        for (let position = known - 1; position > 0; position -= 1) {
            const step = path.at(position - 1);
            if (!this.regions.halved(step, split)) result = this.moved(result, step);
        }
        return result;
    }

    // The place that the last step of the other one leads to from here.
    private moved(this: mut<Storage>, region: RegionId, other: RegionId): RegionId {
        const holder = this.inside(region, true);
        const type = this.typeOf(other);
        const lent = this.lent.at(other.position);
        const next = this.regions.again(region, other);
        this.keep(next, type, holder);
        if (lent === 0) return next;
        const target = this.typeAt(lent - 1);
        return this.refer(next, target);
    }

    // What the caller has put into the cell. An array or a union can have loans of several types, so the fields of what
    // they refer to are not told apart.
    target(this: mut<Storage>, cell: RegionId): RegionId {
        const mixed = this.types.at(cell.position) !== 0;
        const target = this.regions.target(cell);
        const type = this.lent.at(cell.position);
        const known = type === 0 ? null : this.typeAt(type - 1);
        return this.keep(target, known, mixed ? target.position + 1 : 0);
    }

    // The loan has led to a value of this type.
    know(this: mut<Storage>, region: RegionId, type: TypeId): void { this.keep(region, type, 0); }

    // The region stands for everything below it, so a path through a loan does not go further.
    closed(region: RegionId): boolean {
        const type = this.types.at(region.position);
        if (type === 0 || this.fieldCount(region) === 0) return false;
        let seen: uint32 = 0;
        let at: RegionId | null = region;
        while (at !== null) {
            if (this.types.at(at.position) === type) seen += 1;
            at = this.regions.at(at).parent;
        }
        return seen >= most;
    }

    // The cell for a loan in this region.
    cell(this: mut<Storage>, region: RegionId): RegionId {
        const holder = this.holders.at(region.position);
        const cell = holder === 0 ? region : new Id<Region>(holder - 1);
        if (this.listed.at(cell.position) === 0) {
            this.listed.replace(cell.position, 1);
            const root = this.regions.at(cell).root;
            const last = this.lasts.at(root);
            if (last === 0) this.firsts.replace(root, cell.position + 1);
            else this.nexts.replace(last - 1, cell.position + 1);
            this.lasts.replace(root, cell.position + 1);
        }
        return cell;
    }

    // The array or the union around the region that holds its loans.
    holder(region: RegionId): RegionId | null {
        const holder = this.holders.at(region.position);
        return holder === 0 ? null : new Id<Region>(holder - 1);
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
        if (type === 0 || row.label >= this.fieldCount(over)) return true;
        const field = this.evidence.field(this.typeAt(type - 1), row.label);
        return field.content.owned() ? this.some(field.type) : field.content.mutable();
    }

    private some(type: TypeId): boolean {
        for (let position: uint32 = 0; position < this.evidence.loanCount(type); position += 1) {
            if (!this.evidence.loan(type, position).access.read()) return true;
        }
        return false;
    }

    // The regions of a slot that hold a loan, in the order in which they came.
    first(root: uint32): RegionId | null { return listed(this.firsts.at(root)); }
    after(cell: RegionId): RegionId | null { return listed(this.nexts.at(cell.position)); }

    // The cell of a loan position in a value of this type.
    position(this: mut<Storage>, value: RegionId, type: TypeId, position: uint32): RegionId {
        let region = value;
        let at = type;
        const depth = this.evidence.loan(type, position).depth;
        for (let step: uint32 = 0; step < depth; step += 1) {
            if (this.closed(region)) return this.cell(region);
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
        if (!owned) {
            result.append(this.cell(region));
            return move(result);
        }
        const count = this.evidence.loanCount(type);
        for (let position: uint32 = 0; position < count; position += 1) result.append(this.position(region, type, position));
        return move(result);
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

    // Whether the region is behind a loan that the caller has provided.
    behind(region: RegionId): boolean {
        let at: RegionId | null = region;
        while (at !== null) {
            const row = this.regions.at(at);
            if (row.refers()) return true;
            at = row.parent;
        }
        return false;
    }

    // Exactly one place, and not more than that.
    exact(region: RegionId): boolean {
        return !this.regions.at(region).uncertain && this.holders.at(region.position) === 0 && !this.closed(region);
    }
}

function listed(entry: uint32): RegionId | null { return entry === 0 ? null : new Id<Region>(entry - 1); }
