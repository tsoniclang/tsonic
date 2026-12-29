import { Id } from "../../base/identity/id.js";
import type { Body } from "../../core/bodies/body.js";
import type { ClosureKey } from "../../core/storage/key.js";
import {
    AbsentConstant,
    AggregateConstant,
    CallableConstant,
    type Constant,
    type ConstantId,
    FilledConstant,
    ScalarConstant,
    TextConstant,
} from "../../core/storage/constant.js";
import { type borrow, Error, is, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, popRow, rowCount } from "../../platform/list.js";
import { NumericBits } from "../../platform/bits.js";
import { kindChar, kindAbsence, kindBoolean, kindList, kindString, numeric } from "../../types/domains/domains.js";
import type { Types } from "../../types/formation/formation.js";
import { type TypeId, UnionType } from "../../types/rows/type-rows.js";
import { Scalar, truth } from "../../types/domains/value.js";
import type { Account } from "./account.js";
import { ownedCapture } from "./frame.js";
import type { Memory } from "./memory.js";
import { Prohibited } from "./outcome.js";
import type { Source } from "./source.js";
import {
    Cell,
    CellPlace,
    FunctionValue,
    type ObjectId,
    ObjectMark,
    plainCell,
    ShownValue,
    TextValue,
    type Value,
} from "./value.js";

export function isUnion(types: Types, type: TypeId): boolean {
    return is<UnionType>(types.at(type).shape);
}

function absenceOf(types: Types, union: TypeId): TypeId | null {
    for (let position: uint32 = 0; position < types.alternativeCount(union); position += 1) {
        const arm = types.alternative(union, position);
        if (types.kind(arm).same(kindAbsence)) {
            return arm;
        }
    }
    return null;
}

// What `ArrayFill` puts into every element, or null if the type has no zero value.
export function zeroOf(types: Types, type: TypeId): Cell | null {
    if (isUnion(types, type)) {
        const absence = absenceOf(types, type);
        return absence === null ? null : new Cell(Scalar.absent(), absence);
    }
    const kind = types.kind(type);
    const domain = numeric(kind);
    if (domain !== null) {
        return plainCell(Scalar.number(domain, new NumericBits(0, 0, 0, 0)));
    }
    if (kind.same(kindBoolean)) {
        return plainCell(truth(false));
    }
    if (kind.same(kindChar)) {
        return plainCell(Scalar.character(0));
    }
    return kind.same(kindAbsence) ? plainCell(Scalar.absent()) : null;
}

// The arm of a union that a constant holds. A text is the only constant that does not name its type.
export function armOf(source: Source, union: AggregateConstant): TypeId {
    const payload = source.value(source.component(union.components, 0));
    if (is<ScalarConstant>(payload)) {
        return payload.type;
    }
    if (is<AbsentConstant>(payload)) {
        return payload.type;
    }
    if (is<AggregateConstant>(payload)) {
        return payload.type;
    }
    if (is<FilledConstant>(payload)) {
        return payload.type;
    }
    if (is<CallableConstant>(payload)) {
        return payload.type;
    }
    for (let position: uint32 = 0; position < source.types().alternativeCount(union.type); position += 1) {
        const arm = source.types().alternative(union.type, position);
        if (source.types().kind(arm).same(kindString)) {
            return arm;
        }
    }
    throw new Error("The union has no text");
}

// A constant whose value needs no object, or null.
export function flat(constant: Constant): Value | null {
    if (is<ScalarConstant>(constant)) {
        return constant.value;
    }
    if (is<TextConstant>(constant)) {
        return new TextValue(constant.value);
    }
    if (is<AbsentConstant>(constant)) {
        return Scalar.absent();
    }
    if (is<CallableConstant>(constant)) {
        return new FunctionValue(constant.target, null);
    }
    return null;
}

// A cell of a new object that still has to get its value.
class Waiting implements ImplicitlyCopyable {
    readonly from: ConstantId;
    readonly into: CellPlace;

    constructor(from: ConstantId, into: CellPlace) {
        this.from = from;
        this.into = into;
    }
}

// Makes the values of constants. An object gets its parts one after the other, without recursion.
class Loading {
    private waiting: List<Waiting>;

    constructor() {
        this.waiting = createList<Waiting>();
    }

    private elements(
        this: mut<Loading>,
        source: Source,
        memory: mut<Memory>,
        account: mut<Account>,
        constant: FilledConstant,
    ): ObjectId | null {
        const count = constant.changes.count;
        const element = source.types().argument(constant.type, 0);
        const zero = zeroOf(source.types(), element);
        const length = source.types().size(source.types().extent(constant.type));
        if (zero === null || length === null) {
            throw new Error("Expected an array of zeros");
        }
        if (!account.takeSteps(count) || !account.takeFilled() || !account.takeElements(count)) {
            return null;
        }
        const object = memory.fill(length, zero);
        for (let index: uint32 = 0; index < count; index += 1) {
            const change = source.change(constant.changes, index);
            appendRow(this.waiting, new Waiting(change.value, new CellPlace(object, change.position)));
        }
        return object;
    }

    private parts(
        this: mut<Loading>,
        source: Source,
        memory: mut<Memory>,
        account: mut<Account>,
        constant: AggregateConstant,
    ): ObjectId | null {
        const count = constant.components.count;
        if (!account.takeSteps(count) || !account.takeObject(count)) {
            return null;
        }
        const growing = source.types().kind(constant.type).same(kindList);
        const object = growing ? memory.open(count) : memory.make(count);
        for (let position: uint32 = 0; position < count; position += 1) {
            const part = source.component(constant.components, position);
            appendRow(this.waiting, new Waiting(part, new CellPlace(object, position)));
        }
        return object;
    }

    // Null if the account does not have enough.
    private one(
        this: mut<Loading>,
        source: Source,
        memory: mut<Memory>,
        account: mut<Account>,
        id: ConstantId,
    ): Cell | null {
        let constant = source.value(id);
        let arm: TypeId | null = null;
        if (is<AggregateConstant>(constant) && isUnion(source.types(), constant.type)) {
            arm = armOf(source, constant);
            constant = source.value(source.component(constant.components, 0));
        }
        const known = flat(constant);
        if (known !== null) {
            return new Cell(known, arm);
        }
        let object: ObjectId | null = null;
        if (is<FilledConstant>(constant)) {
            object = this.elements(source, memory, account, constant);
        } else if (is<AggregateConstant>(constant)) {
            object = this.parts(source, memory, account, constant);
        }
        return object === null ? null : new Cell(object, arm);
    }

    load(this: mut<Loading>, source: Source, memory: mut<Memory>, account: mut<Account>, id: ConstantId): Cell | null {
        const result = this.one(source, memory, account, id);
        while (rowCount(this.waiting) !== 0) {
            const next = popRow(this.waiting);
            const cell = this.one(source, memory, account, next.from);
            if (cell === null) {
                return null;
            }
            memory.write(next.into.object, next.into.position, cell);
        }
        return result;
    }
}

// The value of a constant, in new objects. Null if the account does not have enough.
export function valueOf(source: Source, memory: mut<Memory>, account: mut<Account>, id: ConstantId): Cell | null {
    const known = flat(source.value(id));
    if (known !== null) {
        return plainCell(known);
    }
    let loading = new Loading();
    return loading.load(source, memory, account, id);
}

// A new object with the same number of cells, or null if the account does not have enough.
function likeness(memory: mut<Memory>, account: mut<Account>, object: ObjectId): ObjectId | null {
    const zero = memory.zero(object);
    const written = memory.positions(object).count();
    if (!account.takeSteps(written)) {
        return null;
    }
    if (zero === null) {
        return account.takeObject(written) ? memory.make(written) : null;
    }
    const length = memory.count(object);
    return account.takeFilled() && account.takeElements(written) ? memory.fill(length, zero) : null;
}

// A repeated environment or interface must not give two owners the same storage.
function repeated(source: Source, cell: Cell): Cell | Prohibited {
    const value = cell.value;
    if (value === null) {
        throw new Error("The place is empty");
    }
    if (is<ShownValue>(value) && value.owner) {
        return new Prohibited(null, false, null);
    }
    if (is<FunctionValue>(value) && value.environment !== null) {
        const target = value.target;
        if (!is<Id<ClosureKey>>(target)) {
            throw new Error("Expected a closure");
        }
        const body: borrow<Body> = source.closure(target).code.body;
        for (let i: uint32 = 0; i < body.captures.count; i += 1) {
            if (ownedCapture(body, i) !== null) {
                return new Prohibited(null, false, null);
            }
        }
    }
    return cell;
}

// An object, and the new one that gets copies of its cells.
class Pair implements ImplicitlyCopyable {
    readonly from: ObjectId;
    readonly into: ObjectId;

    constructor(from: ObjectId, into: ObjectId) {
        this.from = from;
        this.into = into;
    }
}

// Null only if the account does not have enough.
export type Copied = Cell | Prohibited | null;

function copyCell(
    source: Source,
    memory: mut<Memory>,
    account: mut<Account>,
    waiting: mut<List<Pair>>,
    cell: Cell,
): Copied {
    const value = cell.value;
    if (!is<Id<ObjectMark>>(value)) {
        return repeated(source, cell);
    }
    const object = likeness(memory, account, value);
    if (object === null) {
        return null;
    }
    appendRow(waiting, new Pair(value, object));
    return new Cell(object, cell.arm);
}

// Publish the copy only after all its cells have been copied.
export function copyOf(source: Source, memory: mut<Memory>, account: mut<Account>, cell: Cell): Copied {
    let waiting = createList<Pair>();
    const result = copyCell(source, memory, account, waiting, cell);
    if (!is<Cell>(result)) {
        return result;
    }
    while (rowCount(waiting) !== 0) {
        const next = popRow(waiting);
        const positions = memory.positions(next.from);
        for (let index: uint32 = 0; index < positions.count(); index += 1) {
            const position = positions.at(index);
            const part = memory.read(next.from, position);
            const copied = copyCell(source, memory, account, waiting, part);
            if (!is<Cell>(copied)) {
                return copied;
            }
            memory.write(next.into, position, copied);
        }
    }
    return result;
}
