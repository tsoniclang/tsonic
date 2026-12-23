import { Id } from "../base/id.js";
import { Uint32Vector, zeros } from "../base/uint32-vector.js";
import type { BodyRows } from "../core/body.js";
import { ArrayBuild, ClosureBuild, InterfaceBuild, Widen } from "../core/build.js";
import { Call } from "../core/call.js";
import { Convert } from "../core/compute.js";
import type { Constant } from "../core/constant.js";
import { Advance, Await, Yield } from "../core/control.js";
import { Inputs } from "../core/inputs.js";
import type { ScopeId } from "../core/marks.js";
import { ElementStep, FieldStep, PayloadStep, type PlaceId, type Taken, TargetStep, stepType } from "../core/place.js";
import { InputSlot, type Slot, type SlotId, SlotUse, temporarySlot } from "../core/slot.js";
import { Borrow, Copy, Move, Write } from "../core/transfer.js";
import { type borrow, type ImplicitlyCopyable, is, move, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../platform/list.js";
import type { TypeId } from "../types/type-rows.js";
import type { Program } from "./program.js";
import type { Moment, ReadRule } from "./read-rule.js";
import { lentSlots } from "./slot-access.js";
import type { TypeContents } from "./type-contents.js";

// What an expression needs of a slot while nobody has used it.
class Need implements ImplicitlyCopyable {
    readonly label: string;

    constructor(label: string) { this.label = label; }
    same(other: Need): boolean { return this.label === other.label; }
}

// Only which place it is. The value there may change, because the expression is a loan of it.
const needPlace = new Need("place");
// The same, and the way to the place goes through something that others can replace.
const needWay = new Need("way");
// The value. The target can read it as late as the operation that uses the expression.
const needValue = new Need("value");

// A slot that a nested expression still refers to.
class LateRead implements ImplicitlyCopyable {
    readonly slot: SlotId;
    readonly time: uint32;
    readonly need: Need;
    // Something else than an operation on this slot can change it: another handle of the same object, or the place that
    // a stored loan refers to.
    readonly open: boolean;

    constructor(slot: SlotId, time: uint32, need: Need, open: boolean) {
        this.slot = slot;
        this.time = time;
        this.need = need;
        this.open = open;
    }
}

// An expression with more of them is not nested, so that the work for each operation has a limit.
const most: uint32 = 8;

// What lies between the root of a place and its end.
class Way implements ImplicitlyCopyable {
    // It follows a loan.
    readonly loan: boolean;
    // It follows a loan in the root itself, and the function did not get that loan as an input.
    readonly local: boolean;
    // What it goes through can be changed by others.
    readonly open: boolean;

    constructor(loan: boolean, local: boolean, open: boolean) {
        this.loan = loan;
        this.local = local;
        this.open = open;
    }
}

// A target that reads a place when the operation runs that uses it. The answer also holds if it reads the place earlier.
export class LateReads implements ReadRule {
    private readonly program: borrow<Program, program>;
    private readonly contents: borrow<TypeContents, contents>;
    private rows: List<LateRead>;
    // For each temporary its rows. A count above the limit says that the expression cannot be nested.
    private firsts: Uint32Vector;
    private counts: Uint32Vector;
    private nested: Uint32Vector;
    // Somebody else can have a loan that changes the slot.
    private lent: Uint32Vector;
    // The time of the last operation that wrote the slot or something in it.
    private changed: Uint32Vector;
    // The last operation that wrote anything, and the last one that ran other code.
    private written: uint32;
    private outside: uint32;

    constructor(program: Program, contents: TypeContents, body: BodyRows) {
        const count = body.slots.count();
        this.program = program;
        this.contents = contents;
        this.rows = createList<LateRead>();
        this.firsts = zeros(count);
        this.counts = zeros(count);
        this.nested = zeros(count);
        this.lent = lentSlots(body);
        this.changed = zeros(count);
        this.written = 0;
        this.outside = 0;
    }

    nest(this: mut<LateReads>, slot: SlotId): void { this.nested.replace(slot.position, 1); }

    settled(body: BodyRows, slot: SlotId, use: Moment): boolean {
        const count = this.counts.at(slot.position);
        if (count > most) return false;
        const first = this.firsts.at(slot.position);
        for (let position: uint32 = 0; position < count; position += 1) {
            const row = rowAt(this.rows, first + position);
            if (this.replaced(row) || this.replaces(body, row, use)) return false;
        }
        return true;
    }

    // Whether what the row needs has changed since then.
    private replaced(row: LateRead): boolean {
        if (this.changed.at(row.slot.position) > row.time) return true;
        if (row.need.same(needPlace)) return false;
        if (row.open && (this.written > row.time || this.outside > row.time)) return true;
        return this.lent.at(row.slot.position) !== 0 && this.outside > row.time;
    }

    // Whether the operation that uses the value can change it before it reads the value.
    private replaces(body: BodyRows, row: LateRead, use: Moment): boolean {
        if (!row.need.same(needValue)) return false;
        const operation = use.operation;
        if (!use.releases && !is<Call | Await | Yield | Advance>(operation)) return false;
        if (row.open || this.lent.at(row.slot.position) !== 0) return true;
        if (!is<Write>(operation)) return false;
        const root = body.places.at(operation.place).root;
        return is<Id<Slot>>(root) && root.same(row.slot);
    }

    run(this: mut<LateReads>, body: BodyRows, by: Moment): void {
        const operation = by.operation;
        if (is<Call | Await | Yield | Advance>(operation) || by.releases) this.outside = by.time;
        const place = is<Write>(operation) ? operation.place : is<Move>(operation) ? operation.place : null;
        if (place === null) return;
        const target = body.places.at(place);
        const root = target.root;
        if (!is<Id<Slot>>(root)) return;
        this.changed.replace(root.position, by.time);
        // Nobody has a loan of a temporary that is filled only now.
        const role = body.slots.at(root).role;
        if (target.steps.count !== 0 || !is<SlotUse>(role) || !role.same(temporarySlot)) this.written = by.time;
    }

    leave(this: mut<LateReads>, body: BodyRows, slot: SlotId, scope: ScopeId): void {
        const count = this.counts.at(slot.position);
        const first = this.firsts.at(slot.position);
        for (let position: uint32 = 0; position < count && count <= most; position += 1) {
            const row = rowAt(this.rows, first + position);
            if (body.slots.at(row.slot).scope.same(scope)) this.counts.replace(slot.position, most + 1);
        }
    }

    fill(this: mut<LateReads>, body: BodyRows, slot: SlotId, by: Moment): void {
        const operation = by.operation;
        let rows = createList<LateRead>();
        // Both branches of a choice fill the same temporary.
        const before = this.counts.at(slot.position);
        const first = this.firsts.at(slot.position);
        for (let position: uint32 = 0; position < before && before <= most; position += 1) appendRow(rows, rowAt(this.rows, first + position));
        if (is<Copy>(operation)) this.read(body, operation.place, by.time, rows);
        else if (is<Move>(operation)) this.read(body, operation.place, by.time, rows);
        else if (is<Borrow>(operation)) this.lend(body, operation.place, by.time, rows);
        else if (is<Convert>(operation)) {
            const operand = operation.operand;
            if (operation.from.same(operation.to) && !is<Id<Constant>>(operand)) this.read(body, operand, by.time, rows);
        } else if (is<Write>(operation)) this.pass(body, operation.value, by.time, rows);
        else if (is<Widen>(operation)) this.pass(body, operation.value, by.time, rows);
        else if (is<Call | ArrayBuild | ClosureBuild | InterfaceBuild>(operation) && this.holds(body.slots.at(slot))) this.keep(body, by, rows);
        const count = rowCount(rows);
        const start = rowCount(this.rows);
        this.firsts.replace(slot.position, start);
        this.counts.replace(slot.position, before > most ? before : count);
        for (let position: uint32 = 0; position < count; position += 1) appendRow(this.rows, rowAt(rows, position));
    }

    // Whether a value in the slot can be a loan or have one inside.
    private holds(slot: Slot): boolean {
        const type = slot.type;
        return !slot.content.owned() || this.contents.reads(type) || this.contents.changes(type) || this.contents.functions(type)
            || this.contents.interfaces(type);
    }

    private shared(type: TypeId): boolean {
        const layout = this.program.rows.classLayout(type);
        return layout !== null && layout.form.reference;
    }

    private way(body: BodyRows, id: PlaceId): Way {
        const place = body.places.at(id);
        const root = place.root;
        let loan = false;
        let local = false;
        let open = false;
        let type: TypeId | null = is<Id<Slot>>(root) ? body.slots.at(root).type : null;
        for (let position: uint32 = 0; position < place.steps.count; position += 1) {
            const step = body.steps.at(body.pool.at(place.steps, position));
            if (is<PayloadStep>(step) || (is<FieldStep>(step) && type !== null && this.shared(type))) open = true;
            if (is<TargetStep>(step)) {
                loan = true;
                // While the function runs, only its own operations change what an input refers to.
                if (position !== 0) open = true;
                else local = is<Id<Slot>>(root) && !is<InputSlot>(body.slots.at(root).role);
            }
            type = stepType(step);
        }
        return new Way(loan, local, open);
    }

    // What the expression in a nested temporary refers to. Another slot stands for itself.
    private inside(slot: SlotId, other: LateRead): List<LateRead> {
        let result = createList<LateRead>();
        if (this.nested.at(slot.position) === 0) {
            appendRow(result, other);
            return move(result);
        }
        const first = this.firsts.at(slot.position);
        const count = this.counts.at(slot.position);
        for (let row: uint32 = 0; row < count; row += 1) appendRow(result, rowAt(this.rows, first + row));
        return move(result);
    }

    // The indexes in a place are read when the place is found.
    private indexes(body: BodyRows, id: PlaceId, time: uint32, rows: mut<List<LateRead>>): void {
        const place = body.places.at(id);
        for (let position: uint32 = 0; position < place.steps.count; position += 1) {
            const step = body.steps.at(body.pool.at(place.steps, position));
            if (!is<ElementStep>(step)) continue;
            const index = step.index;
            if (!is<Id<Slot>>(index)) continue;
            const found = this.inside(index, new LateRead(index, time, needWay, false));
            for (let row: uint32 = 0; row < rowCount(found); row += 1) {
                const inner = rowAt(found, row);
                appendRow(rows, new LateRead(inner.slot, inner.time, inner.need.same(needValue) ? needWay : inner.need, inner.open));
            }
        }
    }

    // The expression is the value in a place.
    private read(body: BodyRows, id: PlaceId, time: uint32, rows: mut<List<LateRead>>): void {
        const way = this.way(body, id);
        const root = body.places.at(id).root;
        this.indexes(body, id, time, rows);
        if (!is<Id<Slot>>(root)) return;
        if (this.nested.at(root.position) === 0) {
            appendRow(rows, new LateRead(root, time, needValue, way.open || way.local));
            return;
        }
        const found = this.inside(root, new LateRead(root, time, needValue, false));
        for (let row: uint32 = 0; row < rowCount(found); row += 1) {
            const inner = rowAt(found, row);
            const open = inner.open || way.open;
            // The place of the loan is read now. If the loan itself was read from somewhere, that says nothing about the
            // place that it goes to.
            if (!way.loan) appendRow(rows, new LateRead(inner.slot, inner.time, inner.need, open));
            else if (inner.need.same(needPlace)) appendRow(rows, new LateRead(inner.slot, time, needValue, open));
            else appendRow(rows, new LateRead(inner.slot, inner.time, needValue, true));
        }
    }

    // The expression is a loan of a place.
    private lend(body: BodyRows, id: PlaceId, time: uint32, rows: mut<List<LateRead>>): void {
        const way = this.way(body, id);
        const root = body.places.at(id).root;
        this.indexes(body, id, time, rows);
        if (!is<Id<Slot>>(root)) return;
        const found = this.inside(root, new LateRead(root, time, needPlace, way.local));
        for (let row: uint32 = 0; row < rowCount(found); row += 1) {
            const inner = rowAt(found, row);
            const need = way.open || !inner.need.same(needPlace) ? needWay : needPlace;
            appendRow(rows, new LateRead(inner.slot, inner.time, need, inner.open || way.open));
        }
    }

    // The expression is the value of another one.
    private pass(body: BodyRows, value: Taken, time: uint32, rows: mut<List<LateRead>>): void {
        if (!is<Id<Slot>>(value)) return;
        const found = this.inside(value, new LateRead(value, time, needValue, this.holds(body.slots.at(value))));
        for (let row: uint32 = 0; row < rowCount(found); row += 1) appendRow(rows, rowAt(found, row));
    }

    // The operation has read its inputs. The result can have the loans in them.
    private keep(body: BodyRows, by: Moment, rows: mut<List<LateRead>>): void {
        let inputs = new Inputs();
        inputs.read(body, by.operation);
        for (let position: uint32 = 0; position < inputs.count(); position += 1) {
            const slot = inputs.at(position).slot;
            if (!this.holds(body.slots.at(slot))) continue;
            const found = this.inside(slot, new LateRead(slot, by.time, needPlace, true));
            for (let row: uint32 = 0; row < rowCount(found); row += 1) {
                const inner = rowAt(found, row);
                const read = inner.need.same(needValue);
                appendRow(rows, new LateRead(inner.slot, inner.time, read ? needPlace : inner.need, inner.open || read));
            }
        }
    }
}
