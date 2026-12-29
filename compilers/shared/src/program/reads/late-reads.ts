import { Id } from "../../base/identity/id.js";
import { Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import type { BodyRows } from "../../core/bodies/body.js";
import { ArrayBuild, ClosureBuild, InterfaceBuild, Widen } from "../../core/operations/build.js";
import { Call } from "../../core/operations/call.js";
import { Convert } from "../../core/operations/compute.js";
import type { Constant } from "../../core/storage/constant.js";
import { Advance, Await, Yield } from "../../core/operations/control.js";
import { Inputs } from "../../core/bodies/inputs.js";
import type { ScopeId } from "../../core/storage/marks.js";
import { type PlaceId, selector, type Taken, TargetStep } from "../../core/storage/place.js";
import { InputSlot, type Slot, type SlotId, SlotUse, temporarySlot } from "../../core/storage/slot.js";
import { Borrow, Copy, Move, Write } from "../../core/operations/transfer.js";
import { type borrow, type ImplicitlyCopyable, is, move, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import type { Moment, ReadRule } from "./read-rule.js";
import { lentSlots } from "./slot-access.js";
import type { Verified, Use } from "../../core/bodies/verified.js";
import { base } from "./slot-access.js";

// What an expression needs of a slot while nobody has used it.
class Need implements ImplicitlyCopyable {
    readonly label: string;

    constructor(label: string) {
        this.label = label;
    }
    same(other: Need): boolean {
        return this.label === other.label;
    }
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
    // Something else than an operation on this slot can change it, because the value is in the place of another loan.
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
    // It follows a loan in a field. A step into a `@reference` object is no such step: only the
    // owner in the root and the loans of it lead to what can change there (part 0, section 7).
    readonly open: boolean;

    constructor(loan: boolean, local: boolean, open: boolean) {
        this.loan = loan;
        this.local = local;
        this.open = open;
    }
}

// A target that reads a place when the operation runs that uses it. The answer also holds if it reads the place earlier.
export class LateReads implements ReadRule {
    private readonly dependent: Uint32Vector;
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

    constructor(code: Verified) {
        const body: borrow<BodyRows> = code.body.rows;
        const count = body.slots.count();
        let dependent = zeros(count);
        for (let i: uint32 = 0; i < code.useCount(); i += 1) {
            const use = code.use(new Id<Use>(i));
            if (use.support.count === 0) {
                continue;
            }
            const slot = base(code.body, use.subject);
            if (slot !== null) {
                dependent.replace(slot.position, 1);
            }
        }
        this.dependent = move(dependent);
        this.rows = createList<LateRead>();
        this.firsts = zeros(count);
        this.counts = zeros(count);
        this.nested = zeros(count);
        this.lent = lentSlots(body);
        this.changed = zeros(count);
        this.written = 0;
        this.outside = 0;
    }

    nest(this: mut<LateReads>, slot: SlotId): void {
        this.nested.replace(slot.position, 1);
    }

    settled(body: BodyRows, slot: SlotId, use: Moment): boolean {
        const count = this.counts.at(slot.position);
        if (count > most) {
            return false;
        }
        const first = this.firsts.at(slot.position);
        for (let position: uint32 = 0; position < count; position += 1) {
            const row = rowAt(this.rows, first + position);
            if (this.replaced(row) || this.replaces(body, row, use)) {
                return false;
            }
        }
        return true;
    }

    // Whether what the row needs has changed since then.
    private replaced(row: LateRead): boolean {
        if (this.changed.at(row.slot.position) > row.time) {
            return true;
        }
        if (row.need.same(needPlace)) {
            return false;
        }
        if (row.open && (this.written > row.time || this.outside > row.time)) {
            return true;
        }
        return this.lent.at(row.slot.position) !== 0 && this.outside > row.time;
    }

    // Whether the operation that uses the value can change it before it reads the value.
    private replaces(body: BodyRows, row: LateRead, use: Moment): boolean {
        if (!row.need.same(needValue)) {
            return false;
        }
        const operation = use.operation;
        if (!use.releases && !is<Call | Await | Yield | Advance>(operation)) {
            return false;
        }
        if (row.open || this.lent.at(row.slot.position) !== 0) {
            return true;
        }
        if (!is<Write>(operation)) {
            return false;
        }
        const root = body.places.at(operation.place).root;
        return is<Id<Slot>>(root) && root.same(row.slot);
    }

    run(this: mut<LateReads>, body: BodyRows, by: Moment): void {
        const operation = by.operation;
        if (is<Call | Await | Yield | Advance>(operation) || by.releases) {
            this.outside = by.time;
        }
        const place = is<Write>(operation) ? operation.place : is<Move>(operation) ? operation.place : null;
        if (place === null) {
            return;
        }
        const target = body.places.at(place);
        const root = target.root;
        if (!is<Id<Slot>>(root)) {
            return;
        }
        this.changed.replace(root.position, by.time);
        // Nobody has a loan of a temporary that is filled only now.
        const role = body.slots.at(root).role;
        if (target.steps.count !== 0 || !is<SlotUse>(role) || !role.same(temporarySlot)) {
            this.written = by.time;
        }
    }

    leave(this: mut<LateReads>, body: BodyRows, slot: SlotId, scope: ScopeId): void {
        const count = this.counts.at(slot.position);
        const first = this.firsts.at(slot.position);
        for (let position: uint32 = 0; position < count && count <= most; position += 1) {
            const row = rowAt(this.rows, first + position);
            if (body.slots.at(row.slot).scope.same(scope)) {
                this.counts.replace(slot.position, most + 1);
            }
        }
    }

    fill(this: mut<LateReads>, body: BodyRows, slot: SlotId, by: Moment): void {
        const operation = by.operation;
        let rows = createList<LateRead>();
        // Both branches of a choice fill the same temporary.
        const before = this.counts.at(slot.position);
        const first = this.firsts.at(slot.position);
        for (let position: uint32 = 0; position < before && before <= most; position += 1) {
            appendRow(rows, rowAt(this.rows, first + position));
        }
        if (is<Copy>(operation)) {
            this.read(body, operation.place, by.time, rows);
        } else if (is<Move>(operation)) {
            this.read(body, operation.place, by.time, rows);
        } else if (is<Borrow>(operation)) {
            this.lend(body, operation.place, by.time, rows);
        } else if (is<Convert>(operation)) {
            const operand = operation.operand;
            if (operation.from.same(operation.to) && !is<Id<Constant>>(operand)) {
                this.read(body, operand, by.time, rows);
            }
        } else if (is<Write>(operation)) {
            this.pass(body, operation.value, by.time, rows);
        } else if (is<Widen>(operation)) {
            this.pass(body, operation.value, by.time, rows);
        } else if (is<Call | ArrayBuild | ClosureBuild | InterfaceBuild>(operation) && this.holds(body, slot)) {
            this.keep(body, by, rows);
        }
        const count = rowCount(rows);
        const start = rowCount(this.rows);
        this.firsts.replace(slot.position, start);
        this.counts.replace(slot.position, before > most ? before : count);
        for (let position: uint32 = 0; position < count; position += 1) {
            appendRow(this.rows, rowAt(rows, position));
        }
    }

    // Whether a value in the slot can be a loan or have one inside.
    private holds(body: BodyRows, slot: SlotId): boolean {
        return !body.slots.at(slot).content.owned() || this.dependent.at(slot.position) !== 0;
    }

    private way(body: BodyRows, id: PlaceId): Way {
        const place = body.places.at(id);
        const root = place.root;
        let loan = false;
        let local = false;
        let open = false;
        for (let position: uint32 = 0; position < place.steps.count; position += 1) {
            const step = body.steps.at(body.pool.at(place.steps, position));
            if (!is<TargetStep>(step)) {
                continue;
            }
            loan = true;
            // While the function runs, only its own operations change what an input refers to.
            if (position !== 0) {
                open = true;
            } else {
                local = is<Id<Slot>>(root) && !is<InputSlot>(body.slots.at(root).role);
            }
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
        for (let row: uint32 = 0; row < count; row += 1) {
            appendRow(result, rowAt(this.rows, first + row));
        }
        return move(result);
    }

    // The indexes in a place are read when the place is found.
    private indexes(body: BodyRows, id: PlaceId, time: uint32, rows: mut<List<LateRead>>): void {
        const place = body.places.at(id);
        for (let position: uint32 = 0; position < place.steps.count; position += 1) {
            const step = body.steps.at(body.pool.at(place.steps, position));
            const index = selector(step);
            if (index === null) {
                continue;
            }
            const found = this.inside(index, new LateRead(index, time, needWay, false));
            for (let row: uint32 = 0; row < rowCount(found); row += 1) {
                const inner = rowAt(found, row);
                appendRow(
                    rows,
                    new LateRead(inner.slot, inner.time, inner.need.same(needValue) ? needWay : inner.need, inner.open),
                );
            }
        }
    }

    // The expression is the value in a place.
    private read(body: BodyRows, id: PlaceId, time: uint32, rows: mut<List<LateRead>>): void {
        const way = this.way(body, id);
        const root = body.places.at(id).root;
        this.indexes(body, id, time, rows);
        if (!is<Id<Slot>>(root)) {
            return;
        }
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
            if (!way.loan) {
                appendRow(rows, new LateRead(inner.slot, inner.time, inner.need, open));
            } else if (inner.need.same(needPlace)) {
                appendRow(rows, new LateRead(inner.slot, time, needValue, open));
            } else {
                appendRow(rows, new LateRead(inner.slot, inner.time, needValue, true));
            }
        }
    }

    // The expression is a loan of a place.
    private lend(body: BodyRows, id: PlaceId, time: uint32, rows: mut<List<LateRead>>): void {
        const way = this.way(body, id);
        const root = body.places.at(id).root;
        this.indexes(body, id, time, rows);
        if (!is<Id<Slot>>(root)) {
            return;
        }
        const found = this.inside(root, new LateRead(root, time, needPlace, way.local));
        for (let row: uint32 = 0; row < rowCount(found); row += 1) {
            const inner = rowAt(found, row);
            // Without a loan on the way, the expression in the root is what is lent, so it still needs what it needed.
            const need: Need = !way.loan || (inner.need.same(needPlace) && !way.open) ? inner.need : needWay;
            appendRow(rows, new LateRead(inner.slot, inner.time, need, inner.open || way.open));
        }
    }

    // The expression is the value of another one.
    private pass(body: BodyRows, value: Taken, time: uint32, rows: mut<List<LateRead>>): void {
        if (!is<Id<Slot>>(value)) {
            return;
        }
        const found = this.inside(value, new LateRead(value, time, needValue, this.holds(body, value)));
        for (let row: uint32 = 0; row < rowCount(found); row += 1) {
            appendRow(rows, rowAt(found, row));
        }
    }

    // The operation has read its inputs. The result can have the loans in them.
    private keep(body: BodyRows, by: Moment, rows: mut<List<LateRead>>): void {
        let inputs = new Inputs();
        inputs.read(body, by.operation);
        for (let position: uint32 = 0; position < inputs.count(); position += 1) {
            const slot = inputs.at(position).slot;
            if (!this.holds(body, slot)) {
                continue;
            }
            const found = this.inside(slot, new LateRead(slot, by.time, needPlace, true));
            for (let row: uint32 = 0; row < rowCount(found); row += 1) {
                const inner = rowAt(found, row);
                const read = inner.need.same(needValue);
                appendRow(
                    rows,
                    new LateRead(inner.slot, inner.time, read ? needPlace : inner.need, inner.open || read),
                );
            }
        }
    }
}
