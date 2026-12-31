import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import {
    AbsentConstant,
    AggregateConstant,
    ChangedElement,
    type Constant,
    type ConstantId,
    FilledConstant,
    ScalarConstant,
    TextConstant,
} from "../../core/storage/constant.js";
import type { Field } from "../../core/storage/layout.js";
import type { Run, ProgramPool } from "../../core/storage/run.js";
import { Error, is, move, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, popRow, rowCount } from "../../platform/list.js";
import { kindAbsence, kindArray, kindList, kindUnsafeCell, kindWord } from "../../types/domains/domains.js";
import { sameTypeId, type TypeId } from "../../types/rows/type-rows.js";
import { Scalar } from "../../types/domains/value.js";
import type { Account } from "../state/account.js";
import { isUnion, zeroOf } from "../state/constants.js";
import type { Memory } from "../state/memory.js";
import { type Produced, Prohibited, Refused } from "../state/outcome.js";
import type { ConstantRows } from "../state/source.js";
import { type Cell, type ObjectId, ObjectMark, plainCell, TextValue } from "../state/value.js";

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
    return is<Scalar>(left) && is<Scalar>(right) && left.bits.same(right.bits) && sameTypeId(cell.arm, zero.arm);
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

    begin(this: mut<Storing>, cell: Cell, type: TypeId): void {
        appendRow<Visit | Join | Change>(this.work, new Visit(cell, type));
    }

    // The last constants, in their order.
    private last(this: mut<Storing>, count: uint32): IdList<Constant> {
        const start = this.done.count() - count;
        let result = new IdList<Constant>();
        for (let position = start; position < this.done.count(); position += 1) {
            result.append(this.done.at(position));
        }
        this.done.truncate(start);
        return move(result);
    }

    private join<R extends ConstantRows>(this: mut<Storing>, rows: mut<R>, join: Join): void {
        const parts = this.last(join.count);
        const components = rows.components(parts);
        this.done.append(rows.addConstant(new AggregateConstant(join.type, components)));
    }

    private change<R extends ConstantRows>(this: mut<Storing>, rows: mut<R>, change: Change): void {
        const values = this.last(change.count);
        const start = this.positions.count() - change.count;
        let ids = new IdList<ChangedElement>();
        for (let index: uint32 = 0; index < change.count; index += 1) {
            ids.append(rows.addChange(new ChangedElement(this.positions.at(start + index), values.at(index))));
        }
        this.positions.truncate(start);
        const changes = rows.changes(ids);
        this.done.append(rows.addConstant(new FilledConstant(change.type, changes)));
    }

    private array<R extends ConstantRows>(
        this: mut<Storing>,
        rows: R,
        memory: Memory,
        object: ObjectId,
        type: TypeId,
    ): void {
        const element = rows.types().argument(type, 0);
        const zero = zeroOf(rows.types(), element);
        const written = memory.positions(object);
        const length = memory.count(object);
        let others = new Uint32Vector(0xffff_ffff);
        for (let index: uint32 = 0; index < written.count(); index += 1) {
            const position = written.at(index);
            if (zero === null || !same(memory.read(object, position), zero)) {
                others.append(position);
            }
        }
        const count = others.count();
        const sparse = length - count > count && rows.types().kind(type).same(kindArray);
        if (sparse) {
            appendRow<Visit | Join | Change>(this.work, new Change(type, count));
        } else {
            appendRow<Visit | Join | Change>(this.work, new Join(type, length));
        }
        for (let index = sparse ? count : length; index > 0; index -= 1) {
            const position = sparse ? others.at(index - 1) : index - 1;
            this.begin(memory.read(object, position), element);
        }
        if (!sparse) {
            return;
        }
        for (let index: uint32 = 0; index < count; index += 1) {
            this.positions.append(others.at(index));
        }
    }

    private fields<R extends ConstantRows>(
        this: mut<Storing>,
        rows: R,
        memory: Memory,
        object: ObjectId,
        type: TypeId,
        fields: Run<Field, ProgramPool>,
    ): void {
        const count = fields.count;
        appendRow<Visit | Join | Change>(this.work, new Join(type, count));
        for (let position = count; position > 0; position -= 1) {
            const field = rows.field(fields, position - 1);
            this.begin(memory.read(object, position - 1), field.type);
        }
    }

    // False if the object cannot be a constant.
    private object<R extends ConstantRows>(
        this: mut<Storing>,
        rows: R,
        memory: Memory,
        object: ObjectId,
        type: TypeId,
    ): boolean {
        if (rows.types().kind(type).same(kindArray) || rows.types().kind(type).same(kindList)) {
            this.array(rows, memory, object, type);
            return true;
        }
        const fields = rows.fieldsOf(type);
        if (fields === null) {
            throw new Error("An object without fields");
        }
        const cleanup = rows.cleanup(type);
        if (rows.shared(type) || (cleanup !== null && cleanup.hook !== null)) {
            return false;
        }
        this.fields(rows, memory, object, type, fields);
        return true;
    }

    private visit<R extends ConstantRows>(this: mut<Storing>, rows: mut<R>, memory: Memory, visit: Visit): boolean {
        const value = visit.cell.value;
        if (value === null) {
            throw new Error("A constant without a value");
        }
        if (isUnion(rows.types(), visit.type)) {
            const arm = visit.cell.arm;
            if (arm === null) {
                throw new Error("A union without an arm");
            }
            appendRow<Visit | Join | Change>(this.work, new Join(visit.type, 1));
            this.begin(plainCell(value), arm);
            return true;
        }
        if (is<Scalar>(value)) {
            const absent = value.kind.same(kindAbsence);
            const row: Constant = absent ? new AbsentConstant(visit.type) : new ScalarConstant(visit.type, value);
            this.done.append(rows.addConstant(row));
            return true;
        }
        if (is<TextValue>(value)) {
            this.done.append(rows.addConstant(new TextConstant(visit.type, value.text)));
            return true;
        }
        return is<Id<ObjectMark>>(value) && this.object(rows, memory, value, visit.type);
    }

    // Follow actual values, including the selected arm, never phantom type arguments.
    finish<R extends ConstantRows>(
        this: mut<Storing>,
        rows: mut<R>,
        memory: Memory,
        account: mut<Account>,
    ): ConstantId | MutableStorage | null {
        while (rowCount(this.work) !== 0) {
            const next = popRow(this.work);
            if (is<Join>(next)) {
                this.join(rows, next);
            } else if (is<Change>(next)) {
                this.change(rows, next);
            } else {
                const kind = rows.types().kind(next.type);
                if (kind.same(kindWord) || kind.same(kindUnsafeCell)) {
                    return new MutableStorage();
                }
                if (!admit(memory, account, next.cell) || !this.visit(rows, memory, next)) {
                    return null;
                }
            }
        }
        return this.done.at(0);
    }
}

// Takes what the constant of this object costs.
function admit(memory: Memory, account: mut<Account>, cell: Cell): boolean {
    const value = cell.value;
    if (!is<Id<ObjectMark>>(value) || cell.arm !== null) {
        return true;
    }
    const count = memory.positions(value).count();
    if (!account.takeSteps(count)) {
        return false;
    }
    if (memory.zero(value) === null) {
        return account.takeObject(count);
    }
    return account.takeFilled() && account.takeElements(count);
}

export class MutableStorage implements ImplicitlyCopyable {}

export function constantOf<R extends ConstantRows>(
    memory: Memory,
    rows: mut<R>,
    account: mut<Account>,
    result: Produced,
): ConstantId | MutableStorage | Prohibited | Refused {
    const type = result.type;
    if (type === null) {
        throw new Error("The body has no result");
    }
    let storing = new Storing();
    storing.begin(result.value, type);
    const constant = storing.finish(rows, memory, account);
    if (constant !== null) {
        return constant;
    }
    const shortage = account.shortage();
    return shortage === null ? new Prohibited(null, false, null) : new Refused(shortage, null);
}
