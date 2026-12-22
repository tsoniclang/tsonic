import { Id } from "../base/id.js";
import { ArmStep, ElementStep, FieldStep, type Place, type PlaceId, type Step, TargetStep } from "../core/place.js";
import type { Slot } from "../core/slot.js";
import { Borrow, Copy, Move, type Write } from "../core/transfer.js";
import type { Verified } from "../core/verified.js";
import { Error, is, type mut, type uint32 } from "../platform/core.js";
import { ownedPassing, type PassingMode, type TypeId } from "../types/type-rows.js";
import type { Account } from "./account.js";
import { copyOf, isUnion, valueOf } from "./constants.js";
import { give, lentConstant, owned, present, put, resolve, take } from "./location.js";
import type { Machine } from "./machine.js";
import type { Source } from "./source.js";
import { Cell, CellPlace, ConstantPlace, emptied, ShownValue, ZeroPlace } from "./value.js";

// An independent value of what the place holds. Null if the account does not have enough.
function copied(machine: mut<Machine>, source: Source, account: mut<Account>, code: Verified,
    id: PlaceId): Cell | null {
    const type = code.body.rows.places.at(id).type;
    const spot = resolve(machine, source, code, id);
    const known = present(machine, source, spot, type);
    if (known !== null) return copyOf(machine.memory, account, known);
    const location = spot.location;
    if (!is<ConstantPlace>(location)) throw new Error("Expected a constant");
    const made = valueOf(source, machine.memory, account, location.constant);
    return made === null || spot.arm === null ? made : new Cell(made.value, spot.arm);
}

function lent(machine: Machine, source: Source, code: Verified, id: PlaceId): Cell {
    const spot = resolve(machine, source, code, id);
    const location = spot.location;
    if (is<CellPlace>(location)) {
        const cell = machine.memory.read(location.object, location.position);
        const value = cell.value;
        if (value === null) throw new Error("The place is empty");
        // It is a loan itself, and its cell may get another value while the new loan is used.
        if (is<ShownValue>(value) && !value.owner) return new Cell(value, spot.arm ?? cell.arm);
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

export function transfer(machine: mut<Machine>, source: Source, account: mut<Account>, code: Verified,
    operation: Move | Copy | Borrow): void {
    if (is<Borrow>(operation)) {
        const loan = lent(machine, source, code, operation.place);
        give(machine, operation.result, loan);
    } else if (is<Move>(operation)) {
        const cell = moved(machine, source, account, code, operation.place);
        if (cell !== null) give(machine, operation.result, cell);
    } else {
        const cell = copied(machine, source, account, code, operation.place);
        if (cell !== null) give(machine, operation.result, cell);
    }
}

function stepAt(code: Verified, place: Place, position: uint32): Step {
    return code.body.rows.steps.at(code.body.rows.pool.at(place.steps, position));
}

function typeAfter(step: Step): TypeId {
    if (is<FieldStep>(step)) return step.type;
    if (is<ElementStep>(step)) return step.type;
    if (is<ArmStep>(step)) return step.type;
    return is<TargetStep>(step) ? step.type : step.type;
}

// What the slot or the field at the end of a place holds: a value or a loan. Elements and payloads are values.
function contentAt(source: Source, code: Verified, place: Place): PassingMode {
    const root = place.root;
    const count = place.steps.count;
    if (count === 0) {
        if (!is<Id<Slot>>(root)) throw new Error("A constant is not written");
        return code.body.rows.slots.at(root).content;
    }
    const step = stepAt(code, place, count - 1);
    if (!is<FieldStep>(step)) return ownedPassing;
    let type = place.type;
    if (count > 1) type = typeAfter(stepAt(code, place, count - 2));
    else if (is<Id<Slot>>(root)) type = code.body.rows.slots.at(root).type;
    const layout = source.layout(type);
    if (layout === null) throw new Error("Expected a class");
    return source.field(layout.fields, step.position).content;
}

// Stores the value of a `Write`. What was there before is released already.
export function store(machine: mut<Machine>, source: Source, account: mut<Account>, code: Verified,
    write: Write): void {
    const place = code.body.rows.places.at(write.place);
    const lent = is<Id<Slot>>(write.value) ? null : lentConstant(write.value, contentAt(source, code, place));
    const cell = lent ?? take(machine, source, account, code, write.value);
    if (cell === null) return;
    const target = owned(resolve(machine, source, code, write.place));
    const value = cell.value;
    const loan = is<CellPlace>(value) || is<ConstantPlace>(value) || is<ZeroPlace>(value);
    if (place.steps.count === 0 || loan || isUnion(source.types(), place.type)) {
        put(machine, account, target, cell);
        return;
    }
    // The payload of a union changes, and its arm stays.
    const arm = machine.memory.read(target.object, target.position).arm;
    put(machine, account, target, new Cell(value, arm));
}
