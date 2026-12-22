import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import { Uint32Vector } from "../base/uint32-vector.js";
import { AbsentConstant, AggregateConstant, ChangedElement, type Constant, type ConstantId, FilledConstant,
    ScalarConstant, TextConstant } from "../core/constant.js";
import type { ClassLayout } from "../core/layout.js";
import { Error, is, move, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, type List, popRow, rowCount } from "../platform/list.js";
import { kindAbsence, kindFixedArray } from "../types/domains.js";
import { sameTypeId, type TypeId } from "../types/type-rows.js";
import { Scalar } from "../types/value.js";
import type { Account } from "./account.js";
import { isUnion, zeroOf } from "./constants.js";
import type { Memory } from "./memory.js";
import { type Produced, Prohibited, Refused } from "./outcome.js";
import type { ConstantRows, Source } from "./source.js";
import { type Cell, type ObjectId, ObjectMark, plainCell, TextValue } from "./value.js";

class Visit implements ImplicitlyCopyable {
    readonly cell: Cell;
    readonly type: TypeId;

    constructor(cell: Cell, type: TypeId) {
        this.cell = cell;
        this.type = type;
    }
}

// The last constants are the parts of this one.
class Join implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly count: uint32;

    constructor(type: TypeId, count: uint32) {
        this.type = type;
        this.count = count;
    }
}

// The last constants are the elements at the last positions.
class Change implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly count: uint32;

    constructor(type: TypeId, count: uint32) {
        this.type = type;
        this.count = count;
    }
}

function same(cell: Cell, zero: Cell): boolean {
    const left = cell.value;
    const right = zero.value;
    return is<Scalar>(left) && is<Scalar>(right) && left.bits.low === right.bits.low && left.bits.high === right.bits.high
        && sameTypeId(cell.arm, zero.arm);
}

// Changes a value into constants, the parts before the whole. What is still to do is in a list.
class Storing {
    private work: List<Visit | Join | Change>;
    private done: IdList<Constant>;
    private positions: Uint32Vector;

    constructor() {
        this.work = createList<Visit | Join | Change>();
        this.done = new IdList<Constant>();
        this.positions = new Uint32Vector(0xffff_ffff);
    }

    begin(this: mut<Storing>, cell: Cell, type: TypeId): void { appendRow<Visit | Join | Change>(this.work, new Visit(cell, type)); }

    // The last constants, in their order.
    private last(this: mut<Storing>, count: uint32): IdList<Constant> {
        const start = this.done.count() - count;
        let result = new IdList<Constant>();
        for (let position = start; position < this.done.count(); position += 1) result.append(this.done.at(position));
        this.done.truncate(start);
        return move(result);
    }

    private join(this: mut<Storing>, rows: mut<ConstantRows>, join: Join): void {
        const parts = this.last(join.count);
        const components = rows.components(parts);
        this.done.append(rows.constant(new AggregateConstant(join.type, components)));
    }

    private change(this: mut<Storing>, rows: mut<ConstantRows>, change: Change): void {
        const values = this.last(change.count);
        const start = this.positions.count() - change.count;
        let ids = new IdList<ChangedElement>();
        for (let index: uint32 = 0; index < change.count; index += 1) {
            ids.append(rows.change(new ChangedElement(this.positions.at(start + index), values.at(index))));
        }
        this.positions.truncate(start);
        const changes = rows.changes(ids);
        this.done.append(rows.constant(new FilledConstant(change.type, changes)));
    }

    private array(this: mut<Storing>, source: Source, memory: Memory, object: ObjectId, type: TypeId): void {
        const element = source.types().argument(type, 0);
        const zero = zeroOf(source.types(), element);
        const written = memory.positions(object);
        const length = memory.count(object);
        let others = new Uint32Vector(0xffff_ffff);
        for (let index: uint32 = 0; index < written.count(); index += 1) {
            const position = written.at(index);
            if (zero === null || !same(memory.read(object, position), zero)) others.append(position);
        }
        const count = others.count();
        const sparse = length - count > count;
        if (sparse) appendRow<Visit | Join | Change>(this.work, new Change(type, count));
        else appendRow<Visit | Join | Change>(this.work, new Join(type, length));
        for (let index = sparse ? count : length; index > 0; index -= 1) {
            const position = sparse ? others.at(index - 1) : index - 1;
            this.begin(memory.read(object, position), element);
        }
        if (!sparse) return;
        for (let index: uint32 = 0; index < count; index += 1) this.positions.append(others.at(index));
    }

    private fields(this: mut<Storing>, source: Source, memory: Memory, object: ObjectId, layout: ClassLayout): void {
        const count = layout.fields.count;
        appendRow<Visit | Join | Change>(this.work, new Join(layout.type, count));
        for (let position = count; position > 0; position -= 1) {
            const field = source.field(layout.fields, position - 1);
            this.begin(memory.read(object, position - 1), field.type);
        }
    }

    // False if the object cannot be a constant.
    private object(this: mut<Storing>, source: Source, memory: Memory, object: ObjectId, type: TypeId): boolean {
        if (source.types().kind(type).same(kindFixedArray)) {
            this.array(source, memory, object, type);
            return true;
        }
        const layout = source.layout(type);
        if (layout === null) throw new Error("An object without a class");
        const cleanup = source.cleanup(type);
        if (layout.reference || (cleanup !== null && cleanup.hook !== null)) return false;
        this.fields(source, memory, object, layout);
        return true;
    }

    private visit(this: mut<Storing>, source: Source, memory: Memory, rows: mut<ConstantRows>, visit: Visit): boolean {
        const value = visit.cell.value;
        if (value === null) throw new Error("A constant without a value");
        if (isUnion(source.types(), visit.type)) {
            const arm = visit.cell.arm;
            if (arm === null) throw new Error("A union without an arm");
            appendRow<Visit | Join | Change>(this.work, new Join(visit.type, 1));
            this.begin(plainCell(value), arm);
            return true;
        }
        if (is<Scalar>(value)) {
            const absent = value.kind.same(kindAbsence);
            this.done.append(rows.constant(absent ? new AbsentConstant(visit.type) : new ScalarConstant(visit.type, value)));
            return true;
        }
        if (is<TextValue>(value)) {
            this.done.append(rows.constant(new TextConstant(value.text)));
            return true;
        }
        return is<Id<ObjectMark>>(value) && this.object(source, memory, value, visit.type);
    }

    // The constant, or null if the value cannot be one or the account does not have enough.
    finish(this: mut<Storing>, source: Source, memory: Memory, account: mut<Account>, rows: mut<ConstantRows>): ConstantId | null {
        while (rowCount(this.work) !== 0) {
            const next = popRow(this.work);
            if (is<Join>(next)) this.join(rows, next);
            else if (is<Change>(next)) this.change(rows, next);
            else if (!admit(memory, account, next.cell) || !this.visit(source, memory, rows, next)) return null;
        }
        return this.done.at(0);
    }
}

// Takes what the constant of this object costs.
function admit(memory: Memory, account: mut<Account>, cell: Cell): boolean {
    const value = cell.value;
    if (!is<Id<ObjectMark>>(value) || cell.arm !== null) return true;
    const count = memory.positions(value).count();
    if (!account.takeSteps(count)) return false;
    if (memory.zero(value) === null) return account.takeObject(count);
    return account.takeFilled() && account.takeElements(count);
}

export function constantOf(memory: Memory, source: Source, account: mut<Account>, rows: mut<ConstantRows>,
    result: Produced): ConstantId | Prohibited | Refused {
    const type = result.type;
    if (type === null) throw new Error("The body has no result");
    let storing = new Storing();
    storing.begin(result.value, type);
    const constant = storing.finish(source, memory, account, rows);
    if (constant !== null) return constant;
    const shortage = account.shortage();
    return shortage === null ? new Prohibited(null) : new Refused(shortage, null);
}
