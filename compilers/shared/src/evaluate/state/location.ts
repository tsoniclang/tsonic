import type { OperationId } from "../../core/operations/operation.js";
import { Id } from "../../base/identity/id.js";
import type { Call } from "../../core/operations/call.js";
import type { Verified } from "../../core/bodies/verified.js";
import { AggregateConstant, type ConstantId, FilledConstant, type Constant } from "../../core/storage/constant.js";
import {
    ArmStep,
    ElementStep,
    FieldStep,
    type Operand,
    type Place,
    type PlaceId,
    SharedStep,
    type Step,
    type Taken,
    TargetStep,
} from "../../core/storage/place.js";
import { CaptureSlot, type Slot, type SlotId } from "../../core/storage/slot.js";
import { type borrow, Error, is, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import type { Types } from "../../types/formation/formation.js";
import type { PassingMode, TypeId } from "../../types/rows/type-rows.js";
import { Scalar } from "../../types/domains/value.js";
import type { Account } from "./account.js";
import { armOf, type Copied, copyOf, flat, isUnion, valueOf, zeroOf } from "./constants.js";
import type { Machine } from "./machine.js";
import { Prohibited } from "./outcome.js";
import type { Source } from "./source.js";
import {
    Cell,
    CellPlace,
    ConstantPlace,
    emptyCell,
    type Location,
    type ObjectId,
    ObjectMark,
    plainCell,
    ShownValue,
    type Value,
    ZeroPlace,
    placeOf,
    SlicePlace,
} from "./value.js";

// Where a place is. `arm` is set if a loan on the way shows a value as this arm of a union.
export class Spot implements ImplicitlyCopyable {
    readonly location: Location;
    readonly arm: TypeId | null;

    constructor(location: Location, arm: TypeId | null) {
        this.location = location;
        this.arm = arm;
    }
}

export function slotPlace(machine: Machine, code: Verified, slot: SlotId): CellPlace {
    const role = code.body.rows.slots.at(slot).role;
    const frame = machine.frame();
    if (!is<CaptureSlot>(role)) {
        return new CellPlace(frame.slots, slot.position);
    }
    // An operand without an environment was stopped before looking up the capture.
    const environment = frame.environment;
    if (environment === null) {
        throw new Error("A capture without an environment");
    }
    return new CellPlace(environment, role.position);
}

export function slotCell(machine: Machine, code: Verified, slot: SlotId): Cell {
    const place = slotPlace(machine, code, slot);
    return machine.memory.read(place.object, place.position);
}

// Puts the result of an operation into its slot.
export function give(machine: mut<Machine>, slot: SlotId, cell: Cell): void {
    const slots = machine.frame().slots;
    machine.memory.write(slots, slot.position, cell);
}

// The slot of a call whose operation gives a value.
export function resultOf(call: Call): SlotId {
    const slot = call.result;
    if (slot === null) {
        throw new Error("The operation has no result");
    }
    return slot;
}

// Keep the issuing operation and the checked operands together through a suspended action.
export class Instruction {
    readonly code: borrow<Verified, code>;
    readonly id: OperationId;
    readonly call: Call;
    readonly type: TypeId;

    constructor(code: Verified, id: OperationId, call: Call, type: TypeId) {
        this.code = code;
        this.id = id;
        this.call = call;
        this.type = type;
    }
}

export function inputOf(code: Verified, call: Call, position: uint32): Taken {
    return code.body.rows.taken.at(code.body.rows.pool.at(call.inputs, position));
}

// A verified index or arithmetic operand is a scalar.
function scalar(value: Value | null): Scalar {
    if (!is<Scalar>(value)) {
        throw new Error("Expected a number or a truth value");
    }
    return value;
}

// Filled arrays have their own lookup. Other compound constants list their parts.
function component(source: Source, constant: Constant, position: uint32): ConstantId {
    if (!is<AggregateConstant>(constant)) {
        throw new Error("Expected a constant with parts");
    }
    return source.component(constant.components, position);
}

// The listed element, or a zero. The positions of the list rise.
function element(source: Source, constant: Constant, position: uint32, type: TypeId): Location {
    if (!is<FilledConstant>(constant)) {
        return new ConstantPlace(component(source, constant, position));
    }
    let low: uint32 = 0;
    let high = constant.changes.count;
    while (low < high) {
        const middle = low + (high - low) / 2;
        const change = source.change(constant.changes, middle);
        if (change.position === position) {
            return new ConstantPlace(change.value);
        }
        if (change.position < position) {
            low = middle + 1;
        } else {
            high = middle;
        }
    }
    return new ZeroPlace(type);
}

// A field or element in writable storage belongs to an object of the machine.
function objectAt(machine: Machine, place: CellPlace): ObjectId {
    const value = machine.memory.read(place.object, place.position).value;
    if (!is<Id<ObjectMark>>(value)) {
        throw new Error("Expected an object");
    }
    return value;
}

// The arm that is active there.
export function armAt(machine: Machine, source: Source, spot: Spot): TypeId {
    let arm = spot.arm;
    const location = spot.location;
    if (arm === null && is<CellPlace>(location)) {
        arm = machine.memory.read(location.object, location.position).arm;
    }
    if (arm === null && is<ConstantPlace>(location)) {
        const constant = source.value(location.constant);
        if (is<AggregateConstant>(constant)) {
            arm = armOf(source, constant);
        }
    }
    // The only union with a zero has a null member. Its unlisted elements have that arm.
    if (arm === null && is<ZeroPlace>(location)) {
        const zero = zeroOf(source.types(), location.type);
        if (zero !== null) {
            arm = zero.arm;
        }
    }
    if (arm === null) {
        throw new Error("Expected a union with a value");
    }
    return arm;
}

// Whether the type is the arm itself or a union with fewer arms that has it.
export function includes(types: Types, type: TypeId, arm: TypeId): boolean {
    if (!isUnion(types, type)) {
        return type.same(arm);
    }
    for (let position: uint32 = 0; position < types.alternativeCount(type); position += 1) {
        if (types.alternative(type, position).same(arm)) {
            return true;
        }
    }
    return false;
}

function payload(machine: Machine, source: Source, spot: Spot, step: ArmStep): Spot {
    if (!includes(source.types(), step.type, armAt(machine, source, spot))) {
        throw new Error("The arm is not active");
    }
    if (isUnion(source.types(), step.type)) {
        return spot;
    }
    const location = spot.location;
    // A value that is seen as an arm is not in a union itself. The zero of a union is that of its absence.
    if (!is<ConstantPlace>(location) || spot.arm !== null) {
        return new Spot(location, null);
    }
    return new Spot(new ConstantPlace(component(source, source.value(location.constant), 0)), null);
}

// Only a cell holds a loan. A constant can be its target.
function referent(machine: Machine, spot: Spot): Spot {
    const place = spot.location;
    if (!is<CellPlace>(place)) {
        throw new Error("A constant holds no loan");
    }
    const cell = machine.memory.read(place.object, place.position);
    const value = cell.value;
    const target = placeOf(value);
    if (target !== null) {
        return new Spot(target, cell.arm);
    }
    if (is<ShownValue>(value)) {
        return spot;
    }
    throw new Error("Expected a loan");
}

// An element of an array, a list or a slice. `type` is the type of the element.
export function elementAt(machine: Machine, source: Source, location: Location, index: uint32, type: TypeId): Spot {
    const place = is<SlicePlace>(location) ? location.whole : location;
    const position = is<SlicePlace>(location) ? location.start + index : index;
    if (is<CellPlace>(place)) {
        return new Spot(new CellPlace(objectAt(machine, place), position), null);
    }
    if (!is<ConstantPlace>(place)) {
        throw new Error("A zero has no elements");
    }
    return new Spot(element(source, source.value(place.constant), position, type), null);
}

function fieldAt(machine: Machine, source: Source, location: Location, position: uint32): Spot {
    if (is<CellPlace>(location)) {
        return new Spot(new CellPlace(objectAt(machine, location), position), null);
    }
    if (!is<ConstantPlace>(location)) {
        throw new Error("A zero has no fields");
    }
    return new Spot(new ConstantPlace(component(source, source.value(location.constant), position)), null);
}

// The field in the member that is active.
function common(machine: Machine, source: Source, code: Verified, spot: Spot, step: SharedStep): Spot {
    const arm = armAt(machine, source, spot);
    for (let position: uint32 = 0; position < step.fields.count; position += 1) {
        const row = code.body.rows.members.at(code.body.rows.pool.at(step.fields, position));
        const field = row.position;
        if (field === null || !row.member.same(arm)) {
            continue;
        }
        const inside = payload(machine, source, spot, new ArmStep(arm));
        return fieldAt(machine, source, inside.location, field);
    }
    throw new Error("The active member has no such field");
}

function follow(machine: Machine, source: Source, code: Verified, spot: Spot, step: Step): Spot {
    if (is<ArmStep>(step)) {
        return payload(machine, source, spot, step);
    }
    if (is<TargetStep>(step)) {
        return referent(machine, spot);
    }
    const location = spot.location;
    if (is<FieldStep>(step)) {
        return fieldAt(machine, source, location, step.position);
    }
    if (is<SharedStep>(step)) {
        return common(machine, source, code, spot, step);
    }
    // The only other step is through a shared value or a guard, both prohibited in the machine.
    if (!is<ElementStep>(step)) {
        throw new Error("No shared value exists in the compiler");
    }
    const at = step.index;
    const index = scalar(is<Id<Slot>>(at) ? slotCell(machine, code, at).value : flat(source.value(at))).bits.word3;
    return elementAt(machine, source, location, index, step.type);
}

function rooted(machine: Machine, source: Source, code: Verified, place: Place): Spot {
    const root = place.root;
    if (is<Id<Slot>>(root)) {
        return new Spot(slotPlace(machine, code, root), null);
    }
    // A pending module constant stops the machine before the place is resolved.
    const constant = source.constant(root);
    if (constant === null) {
        throw new Error("The constant is not ready");
    }
    return new Spot(new ConstantPlace(constant), null);
}

// The member that a union on the way holds, if the place goes through another one.
export function otherMember(machine: Machine, source: Source, code: Verified, id: PlaceId): TypeId | null {
    const place = code.body.rows.places.at(id);
    if (place.steps.count === 0) {
        return null;
    }
    let spot = rooted(machine, source, code, place);
    for (let position: uint32 = 0; position < place.steps.count; position += 1) {
        const step = code.body.rows.steps.at(code.body.rows.pool.at(place.steps, position));
        if (is<ArmStep>(step)) {
            const arm = armAt(machine, source, spot);
            if (!includes(source.types(), step.type, arm)) {
                return arm;
            }
        }
        spot = follow(machine, source, code, spot, step);
    }
    return null;
}

export function resolve(machine: Machine, source: Source, code: Verified, id: PlaceId): Spot {
    const place = code.body.rows.places.at(id);
    let spot = rooted(machine, source, code, place);
    for (let position: uint32 = 0; position < place.steps.count; position += 1) {
        const step = code.body.rows.steps.at(code.body.rows.pool.at(place.steps, position));
        spot = follow(machine, source, code, spot, step);
    }
    return spot;
}

// A part of the memory. Only this can be written, moved or released.
export function owned(spot: Spot): CellPlace {
    const location = spot.location;
    if (!is<CellPlace>(location) || spot.arm !== null) {
        throw new Error("Expected a place in memory");
    }
    return location;
}

// The cell as an operation takes it from a place of this type. Only a union and a loan keep the arm.
function seen(types: Types, type: TypeId, spot: Spot, cell: Cell): Cell {
    const value = cell.value;
    if (value === null) {
        throw new Error("The place is empty");
    }
    if (placeOf(value) !== null) {
        return cell;
    }
    if (!isUnion(types, type)) {
        return plainCell(value);
    }
    const arm = spot.arm ?? cell.arm;
    if (arm === null) {
        throw new Error("A union without an arm");
    }
    return new Cell(value, arm);
}

// What a place holds. Objects are not copied. Null if the place is a constant that needs objects.
export function present(machine: Machine, source: Source, spot: Spot, type: TypeId): Cell | null {
    const location = spot.location;
    if (is<CellPlace>(location)) {
        return seen(source.types(), type, spot, machine.memory.read(location.object, location.position));
    }
    if (is<ZeroPlace>(location)) {
        const zero = zeroOf(source.types(), location.type);
        // Only an unlisted element of an array with a zero has this location.
        if (zero === null) {
            throw new Error("The type has no zero value");
        }
        return seen(source.types(), type, spot, zero);
    }
    if (!is<ConstantPlace>(location)) {
        throw new Error("A slice is no value");
    }
    const constant = source.value(location.constant);
    const inside = is<AggregateConstant>(constant) && isUnion(source.types(), constant.type);
    const arm = inside ? armAt(machine, source, spot) : null;
    const value = flat(inside ? source.value(component(source, constant, 0)) : constant);
    return value === null ? null : seen(source.types(), type, spot, new Cell(value, arm));
}

// Only a constant that needs objects has no cell. Both it and a copy can run out of space.
export function copyPlace(
    machine: mut<Machine>,
    source: Source,
    account: mut<Account>,
    spot: Spot,
    type: TypeId,
): Copied {
    const known = present(machine, source, spot, type);
    if (known !== null) {
        return copyOf(source, machine.memory, account, known);
    }
    const location = spot.location;
    if (!is<ConstantPlace>(location)) {
        throw new Error("Expected a constant");
    }
    const made = valueOf(source, machine.memory, account, location.constant);
    return made === null || spot.arm === null ? made : new Cell(made.value, spot.arm);
}

// Lists and maps require a copy grant for the element type.
export function copyAt(
    machine: mut<Machine>,
    source: Source,
    account: mut<Account>,
    spot: Spot,
    type: TypeId,
): Cell | null {
    const cell = copyPlace(machine, source, account, spot, type);
    if (is<Prohibited>(cell)) {
        throw new Error("Expected a copyable element");
    }
    return cell;
}

// A value that an operation reads and does not take.
export function valueAt(machine: Machine, source: Source, code: Verified, operand: Operand): Value {
    let cell: Cell | null = null;
    if (is<Id<Place>>(operand)) {
        cell = present(
            machine,
            source,
            resolve(machine, source, code, operand),
            code.body.rows.places.at(operand).type,
        );
    } else {
        const known = flat(source.value(operand));
        if (known !== null) {
            cell = plainCell(known);
        }
    }
    if (cell === null || cell.value === null) {
        throw new Error("Expected a value without parts");
    }
    return cell.value;
}

export function scalarAt(machine: Machine, source: Source, code: Verified, operand: Operand): Scalar {
    return scalar(valueAt(machine, source, code, operand));
}

// A constant where a loan for reading is expected. Null for any other input.
export function lentConstant(taken: Taken, content: PassingMode): Cell | null {
    if (is<Id<Slot>>(taken) || !content.read()) {
        return null;
    }
    return plainCell(new ConstantPlace(taken));
}

// Only a constant with parts can require an allocation when taken.
export function take(
    machine: mut<Machine>,
    source: Source,
    account: mut<Account>,
    code: Verified,
    taken: Taken,
): Cell | null {
    return is<Id<Slot>>(taken) ? takeSlot(machine, code, taken) : valueOf(source, machine.memory, account, taken);
}

// A loan in a slot, or a loan of a constant without making any objects.
export function takeLoan(machine: mut<Machine>, code: Verified, taken: Taken): Cell {
    return is<Id<Slot>>(taken) ? takeSlot(machine, code, taken) : plainCell(new ConstantPlace(taken));
}

// Numbers, keys, text, positions and entries have no parts. A loan to one reads its place.
export function takeFlat(machine: mut<Machine>, source: Source, code: Verified, taken: Taken): Value {
    let value: Value | null = null;
    if (is<Id<Slot>>(taken)) {
        const cell = takeSlot(machine, code, taken);
        const place = placeOf(cell.value);
        if (place === null) {
            value = cell.value;
        } else {
            const known = present(machine, source, new Spot(place, cell.arm), code.body.rows.slots.at(taken).type);
            if (known !== null) {
                value = known.value;
            }
        }
    } else {
        value = flat(source.value(taken));
    }
    // A verified operand here cannot be a constant that needs objects, or an empty slot.
    if (value === null) {
        throw new Error("Expected a value without parts");
    }
    return value;
}

export function takeSlot(machine: mut<Machine>, code: Verified, taken: SlotId): Cell {
    const place = slotPlace(machine, code, taken);
    const cell = machine.memory.read(place.object, place.position);
    // Lowering gives each taken slot a single use. A second take is a defect in the body.
    if (cell.value === null) {
        throw new Error("The input was taken before");
    }
    machine.memory.write(place.object, place.position, emptyCell);
    return cell;
}

// Writes a cell, which an element of a filled array gets now if it had none.
export function put(machine: mut<Machine>, account: mut<Account>, place: CellPlace, cell: Cell): void {
    if (!machine.memory.has(place.object, place.position) && !account.takeElements(1)) {
        return;
    }
    machine.memory.write(place.object, place.position, cell);
}
