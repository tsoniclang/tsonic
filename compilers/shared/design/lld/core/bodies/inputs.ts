/** [lld]
 * Owns: Single visit of the operands of an operation, including address inputs
 * Excludes: access rights
 */

import { design } from "../../design.js";
import { IdList } from "../../base/identity/list.js";
import { type Body, type BodyRows } from "./body.js";
import type { ModuleConstantId } from "../storage/key.js";
import type { ConstantId } from "../storage/constant.js";
import type { Build } from "../operations/build.js";
import type { Compute } from "../operations/compute.js";
import type { Operation, OperationId } from "../operations/operation.js";
import { type Parts } from "../operations/parts.js";
import { type PlaceId, type Taken } from "../storage/place.js";
import type { Slot, SlotId } from "../storage/slot.js";
import { type borrow, type ImplicitlyCopyable, type mut, type origins, type uint32 } from "../../platform/core.js";

export class SlotInput implements ImplicitlyCopyable {
    readonly slot: SlotId;
    readonly fixed: boolean;
    readonly taken: boolean;
    readonly place: PlaceId | null;

    constructor(slot: SlotId, fixed: boolean, taken: boolean, place: PlaceId | null) {
        design();
    }
}

export interface InputSink {
    input(this: mut<this>, value: SlotInput): void;
    constant(this: mut<this>, id: ConstantId, take: boolean): void;
    path(this: mut<this>, id: PlaceId): void;
    global(this: mut<this>, id: ModuleConstantId): void;
}

export class Inputs implements InputSink {
    constructor() {
        design();
    }

    count(): uint32 {
        design();
    }
    at(position: uint32): SlotInput {
        design();
    }

    input(this: mut<Inputs>, value: SlotInput): void {
        design();
    }
    constant(this: mut<Inputs>, _id: ConstantId, _take: boolean): void {
        design();
    }
    path(this: mut<Inputs>, _id: PlaceId): void {
        design();
    }
    global(this: mut<Inputs>, _id: ModuleConstantId): void {
        design();
    }

    read(this: mut<Inputs>, body: BodyRows, operation: Operation): void {
        design();
    }

    append(this: mut<Inputs>, body: BodyRows, operation: Operation): void {
        design();
    }
}

function slot<S extends InputSink>(out: mut<S>, slot: SlotId): void {
    design();
}

function taken<S extends InputSink>(out: mut<S>, value: Taken): void {
    design();
}

function place<S extends InputSink>(
    out: mut<S>,
    body: BodyRows,
    id: PlaceId,
    addressed: boolean,
    identity: boolean,
): void {
    design();
}

export function visitIndices<S extends InputSink>(out: mut<S>, body: BodyRows, id: PlaceId): void {
    design();
}

/** [lld] Visit the prepared callee first among the inputs of the invocation. Use taken for an owned callee and a read for either loan. Argument evaluation precedes this operation. Its earlier exits still own the prepared function. Both invocation exits have handed it off. */
export function visitInputs<S extends InputSink>(out: mut<S>, body: BodyRows, operation: Operation): void {
    design();
}

export class InputRun {
    private readonly rows: borrow<Inputs, rows>;

    constructor(rows: Inputs, first: uint32, end: uint32) {
        design();
    }

    count(): uint32 {
        design();
    }
    at(position: uint32): SlotInput {
        design();
    }
}

export class OperationInputs {
    constructor(body: BodyRows) {
        design();
    }

    of(operation: OperationId): origins<InputRun, this> {
        design();
    }
}

/** [lld] The unique result of a build, or null for completion of an existing object. */
export function builtSlot(operation: Build): SlotId | null {
    design();
}

/** [lld] The unique result of a computation, or null for a bounds check. */
export function computedSlot(operation: Compute): SlotId | null {
    design();
}

export function resultOf(operation: Operation): SlotId | null {
    design();
}

export function returnedTo(operation: Operation): SlotId | null {
    design();
}

export function partSlots(body: Body | BodyRows, operation: Parts): IdList<Slot> {
    design();
}
