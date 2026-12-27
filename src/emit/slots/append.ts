import { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { BodyRows } from "@core/bodies/body";
import { Inputs, resultOf } from "@core/bodies/inputs";
import { ArrayBuild, Join } from "@core/operations/build";
import { BuiltInTarget, Call, ValueTarget } from "@core/operations/call";
import { Bound, Compute } from "@core/operations/compute";
import type { OperationId, OperationRow } from "@core/operations/operation";
import { Borrow, Copy, Pin, Unpin, Write } from "@core/operations/transfer";
import { type Constant, ScalarConstant } from "@core/storage/constant";
import { ElementStep, FieldStep, type Place, TargetStep, type Taken } from "@core/storage/place";
import { InputSlot, isTemporary, type Slot, type SlotId } from "@core/storage/slot";
import { type borrow, is, type mut, type uint32 } from "@platform/core";
import { SlotAccess } from "@program/reads/slot-access";
import { type Outline, Spot } from "@program/rows/outline";
import type { Releases } from "@program/targets/releases";
import { builtAdd, builtAppend, builtCount, builtPart, type BuiltIn } from "@types/builtins/operations";
import { kindSlice, kindList } from "@types/domains/domains";
import type { Source } from "../frame/source.js";

function calls(op: Call, name: BuiltIn): boolean {
    const target = op.target;
    return is<BuiltInTarget>(target) && target.operation.same(name);
}

function uses(rows: BodyRows, op: Call, position: uint32, slot: SlotId): boolean {
    const input = rows.taken.at(rows.pool.at(op.inputs, position));
    return is<Id<Slot>>(input) && input.same(slot);
}

// A loan of the list itself, without a selection inside it.
function receiver(rows: BodyRows, loan: Borrow, list: SlotId): boolean {
    const place = rows.places.at(loan.place);
    const root = place.root;
    return loan.access.mutable() && place.steps.count === 0 && is<Id<Slot>>(root) && root.same(list);
}

// Disjoint owned fields below the same receiver. A loan in a field can point back to its sibling.
function siblings(rows: BodyRows, a: Place, b: Place): boolean {
    const x = a.root;
    const y = b.root;
    if (!is<Id<Slot>>(x) || !is<Id<Slot>>(y) || !x.same(y)) return false;
    let different = false;
    for (let p: uint32 = 0; p < a.steps.count || p < b.steps.count; p += 1) {
        const left = p < a.steps.count ? rows.steps.at(rows.pool.at(a.steps, p)) : null;
        const right = p < b.steps.count ? rows.steps.at(rows.pool.at(b.steps, p)) : null;
        if (p === 0 && left !== null && right !== null && is<TargetStep>(left) && is<TargetStep>(right)) continue;
        if (left !== null && !is<FieldStep>(left)) return false;
        if (right !== null && !is<FieldStep>(right)) return false;
        if (left !== null && right !== null && left.position !== right.position) different = true;
    }
    return different;
}

// Definitions used in comparing the saved indices and in following a loan back to its owner.
class Definitions {
    private rows: Uint32Vector;
    private access: SlotAccess;

    constructor(source: Source) {
        const body: borrow<BodyRows> = source.code.body.rows;
        this.rows = zeros(body.slots.count());
        this.access = new SlotAccess(body.slots.count());
        this.access.operations(body);
        this.access.facts(body, source.code.facts);
        const allOperations = body.operations.count();
        for (let position: uint32 = 0; position < allOperations; position += 1) {
            const op = body.operations.at(new Id<OperationRow>(position)).operation;
            const result = resultOf(op);
            if (result !== null) this.rows.replace(result.position, position + 1);
        }
    }

    one(slot: SlotId): boolean {
        return this.access.writes.at(slot) === 1 && this.access.reads.at(slot) === 1 && this.access.kept.at(slot) === 0;
    }

    list(slot: SlotId): boolean {
        return this.access.reads.at(slot) === 3 && this.access.kept.at(slot) === 0;
    }

    at(slot: SlotId): OperationId | null {
        const value = this.rows.at(slot.position);
        return value === 0 || this.access.writes.at(slot) !== 1 ? null : new Id<OperationRow>(value - 1);
    }

    // A change through the temporary loan of += is a change to the borrowed root.
    owner(rows: BodyRows, slot: SlotId): SlotId {
        let root = slot;
        while (true) {
            const id = this.at(root);
            if (id === null) return root;
            const op = rows.operations.at(id).operation;
            if (!is<Borrow>(op)) return root;
            const base = rows.places.at(op.place).root;
            if (!is<Id<Slot>>(base)) return root;
            root = base;
        }
    }

    private borrowed(rows: BodyRows, slot: SlotId): Place | null {
        const id = this.at(slot);
        if (id === null) return null;
        const op = rows.operations.at(id).operation;
        return is<Borrow>(op) ? rows.places.at(op.place) : null;
    }

    // Two evaluations of the same simple subscript. Keep both checks in the output.
    index(source: Source, outline: Outline, a: Taken, b: Taken): boolean {
        if (is<Id<Constant>>(a)) {
            if (!is<Id<Constant>>(b)) return false;
            const x = source.program.rows.constants.at(a);
            const y = source.program.rows.constants.at(b);
            return is<ScalarConstant>(x) && is<ScalarConstant>(y) && x.type.same(y.type) && x.value.bits.low === y.value.bits.low && x.value.bits.high === y.value.bits.high;
        }
        if (!is<Id<Slot>>(b) || source.nested(a) || source.nested(b)) return false;
        if (a.same(b)) return true;
        const left = this.at(a);
        const right = this.at(b);
        if (left === null || right === null) return false;
        const start = outline.spot(left);
        const end = outline.spot(right);
        if (start.block !== end.block || start.position >= end.position) return false;
        const rows: borrow<BodyRows> = source.code.body.rows;
        const x = rows.operations.at(left).operation;
        const y = rows.operations.at(right).operation;
        if (!is<Copy>(x) || !is<Copy>(y)) return false;
        const first = source.place(x.place);
        const second = source.place(y.place);
        const root = first.root;
        const other = second.root;
        if (!is<Id<Slot>>(root) || !is<Id<Slot>>(other) || !root.same(other) || first.steps.count !== second.steps.count) return false;
        for (let i: uint32 = 0; i < first.steps.count; i += 1) {
            if (!is<TargetStep>(rows.steps.at(rows.pool.at(first.steps, i))) || !is<TargetStep>(rows.steps.at(rows.pool.at(second.steps, i)))) return false;
        }
        for (let p = start.position + 1; p < end.position; p += 1) {
            const op = rows.operations.at(outline.operation(rows, new Spot(start.block, p))).operation;
            if (is<Call>(op) && calls(op, builtCount)) continue;
            if (!is<Copy | Borrow | Bound | Pin>(op)) return false;
        }
        return true;
    }

    same(source: Source, outline: Outline, target: Place, read: Place): boolean {
        const a = target.root;
        const b = read.root;
        if (!is<Id<Slot>>(a) || !is<Id<Slot>>(b) || !a.same(b) || source.nested(a) || target.steps.count !== read.steps.count) return false;
        const rows: borrow<BodyRows> = source.code.body.rows;
        for (let i: uint32 = 0; i < target.steps.count; i += 1) {
            const x = rows.steps.at(rows.pool.at(target.steps, i));
            const y = rows.steps.at(rows.pool.at(read.steps, i));
            if (is<TargetStep>(x) && is<TargetStep>(y) && i === 0) continue;
            if (is<FieldStep>(x) && is<FieldStep>(y) && x.position === y.position) continue;
            if (is<ElementStep>(x) && is<ElementStep>(y) && this.index(source, outline, x.index, y.index)) continue;
            return false;
        }
        return true;
    }

    // A local slice can already point into the destination, even when its own slot differs.
    // Follow full and checked parts back to a separate owner or a different input.
    separate(source: Source, destination: Place, call: Call): boolean {
        const rows: borrow<BodyRows> = source.code.body.rows;
        const root = destination.root;
        if (!is<Id<Slot>>(root)) return false;
        let at = rows.pool.at(call.inputs, 2);
        const owner = this.owner(rows, root);
        if (!source.slot(owner).content.owned() && !is<InputSlot>(source.slot(owner).role)) return false;
        while (true) {
            const current = rows.taken.at(at);
            if (!is<Id<Slot>>(current)) return false;
            const id = this.at(current);
            if (id === null) return false;
            const op = rows.operations.at(id).operation;
            if (is<Call>(op) && calls(op, builtPart)) {
                at = rows.pool.at(op.inputs, 0);
                continue;
            }
            if (!is<Borrow>(op)) return false;
            const place = source.place(op.place);
            const base = place.root;
            if (!is<Id<Slot>>(base)) return true;
            if (owner.same(base)) return siblings(rows, destination, place) && source.program.types.kind(place.type).same(kindList);
            const input = is<InputSlot>(source.slot(base).role);
            if (!input && !source.slot(base).content.owned()) return false;
            const slice = source.program.types.kind(place.type).same(kindSlice);
            if (slice && !input) return false;
            for (let p: uint32 = 0; p < place.steps.count; p += 1) {
                const step = rows.steps.at(rows.pool.at(place.steps, p));
                if (is<TargetStep>(step) && p === 0 && input) continue;
                if (slice || !is<FieldStep>(step)) return false;
            }
            return true;
        }
    }

    // A direct call has only its inputs. Use the common answers for hidden loans and closures.
    // The caller also checks every read that produces these inputs against the destination.
    independent(source: Source, call: Call): boolean {
        if (is<ValueTarget>(call.target)) return false;
        const rows: borrow<BodyRows> = source.code.body.rows;
        for (let position: uint32 = 0; position < call.inputs.count; position += 1) {
            const value = rows.taken.at(rows.pool.at(call.inputs, position));
            if (!is<Id<Slot>>(value)) continue;
            const slot = source.slot(value);
            const type = slot.type;
            if (slot.content.mutable() || source.layout.contents.changes(type) || source.layout.contents.reads(type)) return false;
            if (source.layout.contents.functions(type) || source.layout.contents.interfaces(type)) return false;
        }
        return true;
    }

    clear(source: Source, outline: Outline, destination: Place, begin: Spot, end: Spot): boolean {
        if (begin.block !== end.block || begin.position >= end.position) return false;
        const rows: borrow<BodyRows> = source.code.body.rows;
        const root = destination.root;
        if (!is<Id<Slot>>(root)) return false;
        const owner = this.owner(rows, root);
        const loan = destination.steps.count === 1 && is<TargetStep>(rows.steps.at(rows.pool.at(destination.steps, 0))) ? this.borrowed(rows, root) : null;
        const target = loan === null ? destination : loan;
        let inputs = new Inputs();
        for (let i = begin.position + 1; i < end.position; i += 1) {
            const op = rows.operations.at(outline.operation(rows, new Spot(begin.block, i))).operation;
            if (is<Call>(op)) {
                if (!this.independent(source, op)) return false;
            } else if (!is<Copy | Borrow | Compute>(op)) return false;
            inputs.read(rows, op);
            for (let j: uint32 = 0; j < inputs.count(); j += 1) {
                const slot = inputs.at(j).slot;
                if (!this.owner(rows, slot).same(owner)) continue;
                const read = is<Copy>(op) ? rows.places.at(op.place) : is<Borrow>(op) ? rows.places.at(op.place) : this.borrowed(rows, slot);
                if (read === null || !siblings(rows, target, read)) return false;
            }
        }
        return true;
    }
}

function written(rows: BodyRows, outline: Outline, id: OperationId): OperationId | null {
    const after = outline.following(rows, id);
    if (after === null || !is<Unpin>(rows.operations.at(after).operation)) return after;
    return outline.following(rows, after);
}

// Zero for an ordinary row, one for an omitted row, and the number of the Join or add plus two for the Write.
export class Appends {
    private marks: Uint32Vector;

    constructor(source: mut<Source>, outline: Outline, releases: Releases) {
        const allOperations = source.code.body.rows.operations.count();
        this.marks = zeros(0);
        for (let i: uint32 = 0; i < allOperations; i += 1) {
            const candidate = source.code.body.rows.operations.at(new Id<OperationRow>(i)).operation;
            if (!is<Join>(candidate) && !(is<Call>(candidate) && calls(candidate, builtAppend))) continue;
            this.marks = zeros(allOperations);
            const definitions = new Definitions(source);
            for (let p = i; p < allOperations; p += 1) this.consider(source, outline, releases, definitions, new Id<OperationRow>(p));
            // At the write only the suffix contributes open expressions.
            for (let p: uint32 = 0; p < allOperations; p += 1) {
                if (this.marks.at(p) !== 1) continue;
                const op = source.code.body.rows.operations.at(new Id<OperationRow>(p)).operation;
                if (is<Copy>(op)) source.hold(op.result);
                else if (is<Borrow>(op)) source.hold(op.result);
            }
            break;
        }
    }

    private consider(this: mut<Appends>, source: Source, outline: Outline, releases: Releases, definitions: Definitions, id: OperationId): void {
        const rows: borrow<BodyRows> = source.code.body.rows;
        const op = rows.operations.at(id).operation;
        if (!is<Join>(op) && !(is<Call>(op) && (calls(op, builtAdd) || calls(op, builtAppend)))) return;
        const next = written(rows, outline, id);
        if (next === null || releases.of(source.code.facts.operations.at(next).previous) !== 0) return;
        const write = rows.operations.at(next).operation;
        if (!is<Write>(write)) return;
        const result = write.value;
        if (!is<Id<Slot>>(result) || !isTemporary(source.slot(result))) return;
        const target = source.place(write.place);
        if (is<Join>(op)) {
            if (op.parts.count < 2 || !result.same(op.result) || !definitions.one(result)) return;
            const first = rows.taken.at(rows.pool.at(op.parts, 0));
            if (!is<Id<Slot>>(first) || !definitions.one(first) || !isTemporary(source.slot(first))) return;
            const from = definitions.at(first);
            if (from === null) return;
            const copy = rows.operations.at(from).operation;
            if (!is<Copy>(copy) || copy.written) return;
            if (!definitions.same(source, outline, target, source.place(copy.place))) return;
            if (!definitions.clear(source, outline, target, outline.spot(from), outline.spot(id))) return;
            this.marks.replace(from.position, 1);
        } else {
            // Empty list, full part, append of that part, one more element or run, write back.
            if (!definitions.list(result)) return;
            const start = definitions.at(result);
            if (start === null) return;
            const array = rows.operations.at(start).operation;
            if (!is<ArrayBuild>(array) || array.elements.count !== 0 || !source.program.types.kind(array.type).same(kindList)) return;
            if (source.layout.releasing.has(array.type)) return;
            const first = outline.spot(start);
            const end = outline.spot(id);
            if (first.block !== end.block || first.position + 6 > end.position) return;
            const read = rows.operations.at(outline.operation(rows, new Spot(first.block, first.position + 1))).operation;
            const part = rows.operations.at(outline.operation(rows, new Spot(first.block, first.position + 2))).operation;
            const loan = rows.operations.at(outline.operation(rows, new Spot(first.block, first.position + 3))).operation;
            const copied = new Spot(first.block, first.position + 4);
            const prefix = rows.operations.at(outline.operation(rows, copied)).operation;
            if (!is<Borrow>(read) || !is<Call>(part) || !is<Borrow>(loan) || !is<Call>(prefix)) return;
            if (!calls(part, builtPart) || part.inputs.count !== 1 || !uses(rows, part, 0, read.result)) return;
            const view = part.result;
            if (view === null || !definitions.one(view) || !definitions.one(read.result) || !definitions.one(loan.result)) return;
            if (!receiver(rows, loan, result) || !calls(prefix, builtAppend) || !uses(rows, prefix, 0, loan.result) || !uses(rows, prefix, 2, view)) return;
            const item = new Spot(end.block, end.position - 1);
            const last = rows.operations.at(outline.operation(rows, item)).operation;
            if (!is<Borrow>(last) || !receiver(rows, last, result) || !definitions.one(last.result) || !uses(rows, op, 0, last.result)) return;
            if (!definitions.same(source, outline, target, source.place(read.place))) return;
            if (calls(op, builtAppend) && !definitions.separate(source, target, op)) return;
            if (!definitions.clear(source, outline, target, copied, item)) return;
            for (let p = first.position; p <= copied.position; p += 1) this.marks.replace(outline.operation(rows, new Spot(first.block, p)).position, 1);
            this.marks.replace(outline.operation(rows, item).position, 1);
        }
        this.marks.replace(id.position, 1);
        this.marks.replace(next.position, id.position + 2);
    }

    skip(id: OperationId): boolean { return this.marks.count() !== 0 && this.marks.at(id.position) === 1; }

    extension(source: Source, id: OperationId): Join | Call | null {
        const mark: uint32 = this.marks.count() === 0 ? 0 : this.marks.at(id.position);
        if (mark < 2) return null;
        const op = source.code.body.rows.operations.at(new Id<OperationRow>(mark - 2)).operation;
        return is<Join | Call>(op) ? op : null;
    }
}
