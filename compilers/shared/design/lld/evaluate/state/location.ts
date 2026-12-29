/** [lld]
 * Owns: the step from a place to its location, and reading and writing there; the inputs and the result of a call
 */

import { design } from "../../design.js";
import type { OperationId } from "../../core/operations/operation.js";
import type { Call } from "../../core/operations/call.js";
import type { Verified } from "../../core/bodies/verified.js";
import { type Operand, type PlaceId, type Taken } from "../../core/storage/place.js";
import { type SlotId } from "../../core/storage/slot.js";
import { type borrow, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import type { Types } from "../../types/formation/formation.js";
import type { PassingMode, TypeId } from "../../types/rows/type-rows.js";
import { Scalar } from "../../types/domains/value.js";
import type { Account } from "./account.js";
import { type Copied } from "./constants.js";
import type { Machine } from "./machine.js";
import type { Source } from "./source.js";
import { Cell, CellPlace, type Location, type Value } from "./value.js";

export class Spot implements ImplicitlyCopyable {
    readonly location: Location;
    readonly arm: TypeId | null;

    constructor(location: Location, arm: TypeId | null) {
        design();
    }
}

export function slotPlace(machine: Machine, code: Verified, slot: SlotId): CellPlace {
    design();
}

export function slotCell(machine: Machine, code: Verified, slot: SlotId): Cell {
    design();
}

export function give(machine: mut<Machine>, slot: SlotId, cell: Cell): void {
    design();
}

export function resultOf(call: Call): SlotId {
    design();
}

export class Instruction {
    readonly code: borrow<Verified, code>;
    readonly id: OperationId;
    readonly call: Call;
    readonly type: TypeId;

    constructor(code: Verified, id: OperationId, call: Call, type: TypeId) {
        design();
    }
}

export function inputOf(code: Verified, call: Call, position: uint32): Taken {
    design();
}

export function armAt(machine: Machine, source: Source, spot: Spot): TypeId {
    design();
}

export function includes(types: Types, type: TypeId, arm: TypeId): boolean {
    design();
}

export function elementAt(machine: Machine, source: Source, location: Location, index: uint32, type: TypeId): Spot {
    design();
}

export function otherMember(machine: Machine, source: Source, code: Verified, id: PlaceId): TypeId | null {
    design();
}

export function resolve(machine: Machine, source: Source, code: Verified, id: PlaceId): Spot {
    design();
}

export function owned(spot: Spot): CellPlace {
    design();
}

export function present(machine: Machine, source: Source, spot: Spot, type: TypeId): Cell | null {
    design();
}

export function copyPlace(
    machine: mut<Machine>,
    source: Source,
    account: mut<Account>,
    spot: Spot,
    type: TypeId,
): Copied {
    design();
}

export function copyAt(
    machine: mut<Machine>,
    source: Source,
    account: mut<Account>,
    spot: Spot,
    type: TypeId,
): Cell | null {
    design();
}

export function valueAt(machine: Machine, source: Source, code: Verified, operand: Operand): Value {
    design();
}

export function scalarAt(machine: Machine, source: Source, code: Verified, operand: Operand): Scalar {
    design();
}

export function lentConstant(taken: Taken, content: PassingMode): Cell | null {
    design();
}

export function take(
    machine: mut<Machine>,
    source: Source,
    account: mut<Account>,
    code: Verified,
    taken: Taken,
): Cell | null {
    design();
}

export function takeLoan(machine: mut<Machine>, code: Verified, taken: Taken): Cell {
    design();
}

export function takeFlat(machine: mut<Machine>, source: Source, code: Verified, taken: Taken): Value {
    design();
}

export function takeSlot(machine: mut<Machine>, code: Verified, taken: SlotId): Cell {
    design();
}

export function put(machine: mut<Machine>, account: mut<Account>, place: CellPlace, cell: Cell): void {
    design();
}
