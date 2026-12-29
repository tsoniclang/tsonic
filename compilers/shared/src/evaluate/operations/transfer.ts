import { Held } from "../state/activity.js";
import { Id } from "../../base/identity/id.js";
import { FieldStep, type Place, type PlaceId, type Step, stepType } from "../../core/storage/place.js";
import type { Call } from "../../core/operations/call.js";
import type { Slot } from "../../core/storage/slot.js";
import { Borrow, Copy, Move, type Write } from "../../core/operations/transfer.js";
import type { Verified } from "../../core/bodies/verified.js";
import { Error, is, type mut, type uint32 } from "../../platform/core.js";
import { ownedPassing, type PassingMode, type TypeId } from "../../types/rows/type-rows.js";
import type { Account } from "../state/account.js";
import { isUnion } from "../state/constants.js";
import {
    copyPlace,
    give,
    inputOf,
    lentConstant,
    owned,
    present,
    put,
    resolve,
    resultOf,
    Spot,
    take,
    takeLoan,
} from "../state/location.js";
import type { Machine } from "../state/machine.js";
import { Prohibited } from "../state/outcome.js";
import type { Source } from "../state/source.js";
import { Cell, CellPlace, emptied, placeOf, ShownValue } from "../state/value.js";

function lent(machine: Machine, source: Source, code: Verified, id: PlaceId): Cell {
    const spot = resolve(machine, source, code, id);
    const location = spot.location;
    if (is<CellPlace>(location)) {
        const cell = machine.memory.read(location.object, location.position);
        const value = cell.value;
        if (value === null) {
            throw new Error("The place is empty");
        }
        // It is a loan itself, and its cell may get another value while the new loan is used.
        if (is<ShownValue>(value) && !value.owner) {
            return new Cell(value, spot.arm ?? cell.arm);
        }
    }
    return new Cell(location, spot.arm);
}

function moved(machine: mut<Machine>, source: Source, account: mut<Account>, code: Verified, id: PlaceId): Cell | null {
    const type = code.body.rows.places.at(id).type;
    const spot = resolve(machine, source, code, id);
    const cell = present(machine, source, spot, type);
    const place = owned(spot);
    const left = emptied(machine.memory.read(place.object, place.position));
    put(machine, account, place, left);
    return cell;
}

export function transfer(
    machine: mut<Machine>,
    source: Source,
    account: mut<Account>,
    code: Verified,
    operation: Move | Copy | Borrow,
): Prohibited | null {
    if (is<Borrow>(operation)) {
        const loan = lent(machine, source, code, operation.place);
        give(machine, operation.result, loan);
    } else if (is<Move>(operation)) {
        const cell = moved(machine, source, account, code, operation.place);
        if (cell !== null) {
            give(machine, operation.result, cell);
        }
    } else {
        const place = operation.place;
        const spot = resolve(machine, source, code, place);
        const cell = copyPlace(machine, source, account, spot, code.body.rows.places.at(place).type);
        if (is<Prohibited>(cell)) {
            return cell;
        }
        if (cell !== null) {
            give(machine, operation.result, cell);
        }
    }
    return null;
}

function stepAt(code: Verified, place: Place, position: uint32): Step {
    return code.body.rows.steps.at(code.body.rows.pool.at(place.steps, position));
}

// What the slot or the field at the end of a place holds: a value or a loan. Elements and payloads are values.
function contentAt(source: Source, code: Verified, place: Place): PassingMode {
    const root = place.root;
    const count = place.steps.count;
    if (count === 0) {
        if (!is<Id<Slot>>(root)) {
            throw new Error("A constant is not written");
        }
        return code.body.rows.slots.at(root).content;
    }
    const step = stepAt(code, place, count - 1);
    if (!is<FieldStep>(step)) {
        return ownedPassing;
    }
    let type = place.type;
    if (count > 1) {
        type = stepType(stepAt(code, place, count - 2));
    } else if (is<Id<Slot>>(root)) {
        type = code.body.rows.slots.at(root).type;
    }
    const fields = source.fieldsOf(type);
    if (fields === null) {
        throw new Error("Expected a class or a record");
    }
    return source.field(fields, step.position).content;
}

// Hold both operands before the replacement route begins.
export function hold(
    machine: mut<Machine>,
    source: Source,
    account: mut<Account>,
    code: Verified,
    write: Write,
): Held | null {
    const place = code.body.rows.places.at(write.place);
    const target = owned(resolve(machine, source, code, write.place));
    const lent = is<Id<Slot>>(write.value) ? null : lentConstant(write.value, contentAt(source, code, place));
    const cell = lent ?? take(machine, source, account, code, write.value);
    if (cell === null) {
        return null;
    }
    const next = fitting(source, place.type, machine.memory.read(target.object, target.position), cell);
    return new Held(target, next, null);
}

// The new cell of a place of this type. If it is the payload of a union, the arm stays.
function fitting(source: Source, type: TypeId, before: Cell, cell: Cell): Cell {
    return isUnion(source.types(), type) ? cell : new Cell(cell.value, before.arm);
}

// It has the cost of a `Move` and a `Write`.
export function replace(
    machine: mut<Machine>,
    source: Source,
    account: mut<Account>,
    code: Verified,
    call: Call,
): void {
    const loan = takeLoan(machine, code, inputOf(code, call, 0));
    const cell = take(machine, source, account, code, inputOf(code, call, 1));
    if (cell === null || !account.takeSteps(1)) {
        return;
    }
    const place = placeOf(loan.value);
    if (place === null) {
        throw new Error("Expected a loan");
    }
    const spot = new Spot(place, loan.arm);
    const target = owned(spot);
    const slot = resultOf(call);
    // Validation gives the destination and result the same declared type.
    // The old view limits the obligation, but the whole value keeps its arm.
    const type = code.body.rows.slots.at(slot).type;
    const old = present(machine, source, spot, type);
    if (old === null) {
        throw new Error("Expected a value");
    }
    const next = fitting(source, type, machine.memory.read(target.object, target.position), cell);
    put(machine, account, target, next);
    give(machine, slot, old);
}
