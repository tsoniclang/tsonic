import type { Id } from "../../base/identity/id.js";
import {
    ArrayBuild,
    ArrayFill,
    Begin,
    type Build,
    ClosureBuild,
    Complete,
    InterfaceBuild,
    Join,
    Quoted,
    type Widen,
} from "../../core/operations/build.js";
import type { Slot } from "../../core/storage/slot.js";
import type { Verified } from "../../core/bodies/verified.js";
import { type borrow, Error, type ImplicitlyCopyable, is, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, popRow, rowCount } from "../../platform/list.js";
import { kindArray, kindList } from "../../types/domains/domains.js";
import type { Types } from "../../types/formation/formation.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { Account } from "../state/account.js";
import { quote } from "./describe.js";
import { isUnion, zeroOf } from "../state/constants.js";
import { armAt, give, includes, lentConstant, put, slotCell, Spot, take, takeSlot } from "../state/location.js";
import type { Machine } from "../state/machine.js";
import type { Source } from "../state/source.js";
import { join } from "./scalars.js";
import { Cell, CellPlace, ConstantPlace, FunctionValue, plainCell, ShownValue, placeOf } from "../state/value.js";

function begin(machine: mut<Machine>, source: Source, account: mut<Account>, operation: Begin): void {
    const fields = source.fieldsOf(operation.type);
    if (fields === null) {
        throw new Error("Expected a class or a record");
    }
    const count = fields.count;
    if (!account.takeObject(count)) {
        return;
    }
    const object = machine.memory.make(count);
    give(machine, operation.result, plainCell(object));
}

function array(
    machine: mut<Machine>,
    source: Source,
    account: mut<Account>,
    code: Verified,
    operation: ArrayBuild,
): void {
    const count = operation.elements.count;
    if (!account.takeObject(count)) {
        return;
    }
    const growing = source.types().kind(operation.type).same(kindList);
    const object = growing ? machine.memory.open(count) : machine.memory.make(count);
    for (let position: uint32 = 0; position < count; position += 1) {
        const taken = code.body.rows.taken.at(code.body.rows.pool.at(operation.elements, position));
        const cell = take(machine, source, account, code, taken);
        if (cell === null) {
            return;
        }
        machine.memory.write(object, position, cell);
    }
    give(machine, operation.result, plainCell(object));
}

// A new array and the place in the array around it.
class Filling implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly into: CellPlace | null;

    constructor(type: TypeId, into: CellPlace | null) {
        this.type = type;
        this.into = into;
    }
}

// Each inner array is an object of its own.
function fill(machine: mut<Machine>, source: Source, account: mut<Account>, operation: ArrayFill): void {
    const types: borrow<Types> = source.types();
    let pending = createList<Filling>();
    appendRow(pending, new Filling(operation.type, null));
    while (rowCount(pending) !== 0) {
        const next = popRow(pending);
        const element = types.argument(next.type, 0);
        const length = types.size(types.extent(next.type));
        if (length === null) {
            throw new Error("Open array length");
        }
        const nested = types.kind(element).same(kindArray) || length === 0;
        const zero = nested ? null : zeroOf(types, element);
        if (!nested && zero === null) {
            throw new Error("Expected an array of a type with a zero value");
        }
        if (zero === null ? !account.takeSteps(length) || !account.takeObject(length) : !account.takeFilled()) {
            return;
        }
        const object = zero === null ? machine.memory.make(length) : machine.memory.fill(length, zero);
        for (let position: uint32 = zero === null ? length : 0; position > 0; position -= 1) {
            appendRow(pending, new Filling(element, new CellPlace(object, position - 1)));
        }
        const into = next.into;
        if (into === null) {
            give(machine, operation.result, plainCell(object));
        } else {
            machine.memory.write(into.object, into.position, plainCell(object));
        }
    }
}

function close(machine: mut<Machine>, account: mut<Account>, code: Verified, operation: ClosureBuild): void {
    const count = operation.captures.count;
    if (count === 0) {
        give(machine, operation.result, plainCell(new FunctionValue(operation.body, null)));
        return;
    }
    if (!account.takeObject(count)) {
        return;
    }
    const environment = machine.memory.make(count);
    for (let position: uint32 = 0; position < count; position += 1) {
        const capture = code.body.rows.captures.at(code.body.rows.pool.at(operation.captures, position));
        const cell = takeSlot(machine, code, capture.value);
        machine.memory.write(environment, position, cell);
    }
    give(machine, operation.result, plainCell(new FunctionValue(operation.body, environment)));
}

// An owned value gets a cell of its own, so that the functions behind the interface can have a loan of it.
function show(machine: mut<Machine>, account: mut<Account>, code: Verified, operation: InterfaceBuild): void {
    const owner = operation.access.owned();
    if (owner && !account.takeObject(1)) {
        return;
    }
    const cell = takeSlot(machine, code, operation.value);
    if (owner) {
        const place = new CellPlace(machine.memory.make(1), 0);
        put(machine, account, place, cell);
        give(machine, operation.result, plainCell(new ShownValue(operation.delivery, place, true)));
        return;
    }
    const loan = placeOf(cell.value);
    if (loan === null) {
        throw new Error("Expected a loan");
    }
    give(machine, operation.result, plainCell(new ShownValue(operation.delivery, loan, false)));
}

// The arm of a value of a union. A loan has none of its own, except if it was widened itself.
function activeArm(machine: Machine, source: Source, cell: Cell): TypeId {
    const place = placeOf(cell.value);
    if (place !== null) {
        return armAt(machine, source, new Spot(place, cell.arm));
    }
    const arm = cell.arm;
    if (arm === null) {
        throw new Error("A union without an arm");
    }
    return arm;
}

// The member that the value of a union is, if the narrower union does not have it.
export function outside(machine: Machine, source: Source, code: Verified, operation: Widen): TypeId | null {
    if (!isUnion(source.types(), operation.from)) {
        return null;
    }
    const value = operation.value;
    const cell = is<Id<Slot>>(value) ? slotCell(machine, code, value) : plainCell(new ConstantPlace(value));
    const arm = activeArm(machine, source, cell);
    return includes(source.types(), operation.to, arm) ? null : arm;
}

function widen(machine: mut<Machine>, source: Source, account: mut<Account>, code: Verified, operation: Widen): void {
    const content = code.body.rows.slots.at(operation.result).content;
    const cell = lentConstant(operation.value, content) ?? take(machine, source, account, code, operation.value);
    if (cell === null) {
        return;
    }
    if (!isUnion(source.types(), operation.to)) {
        give(machine, operation.result, cell);
        return;
    }
    if (!isUnion(source.types(), operation.from)) {
        give(machine, operation.result, new Cell(cell.value, operation.from));
        return;
    }
    const arm = activeArm(machine, source, cell);
    if (!includes(source.types(), operation.to, arm)) {
        throw new Error("The active arm is not in the new union");
    }
    give(machine, operation.result, cell);
}

export function build(
    machine: mut<Machine>,
    source: Source,
    account: mut<Account>,
    code: Verified,
    operation: Build,
): void {
    if (is<Begin>(operation)) {
        begin(machine, source, account, operation);
    } else if (is<ArrayBuild>(operation)) {
        array(machine, source, account, code, operation);
    } else if (is<ArrayFill>(operation)) {
        fill(machine, source, account, operation);
    } else if (is<ClosureBuild>(operation)) {
        close(machine, account, code, operation);
    } else if (is<InterfaceBuild>(operation)) {
        show(machine, account, code, operation);
    } else if (is<Join>(operation)) {
        join(machine, source, account, code, operation);
    } else if (is<Quoted>(operation)) {
        const cell = quote(machine, source, account, operation);
        if (cell !== null) {
            give(machine, operation.result, cell);
        }
    } else if (!is<Complete>(operation)) {
        widen(machine, source, account, code, operation);
    }
}
