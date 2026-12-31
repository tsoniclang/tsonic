/** [lld]
 * Owns: which slot the operation in hand fills, the one operation that fills a slot, the origin of a whole function
 *   value, the place that a temporary has lent, the implicit copy lent to a call, which loans wait, and the places
 *   whose loans begin at an operation
 * Excludes: what follows from it
 */

import { design } from "../../design.js";
import { Id } from "../../base/identity/id.js";
import type { IdList } from "../../base/identity/list.js";
import { type borrow, type mut } from "../../platform/core.js";
import { type Body, type BodyRows } from "./body.js";
import { type InputRun } from "./inputs.js";
import type { Operation, OperationId, OperationRow } from "../operations/operation.js";
import { type Place, type PlaceId, type Taken } from "../storage/place.js";
import { type SlotId } from "../storage/slot.js";
import type { ModuleConstantId } from "../storage/key.js";
import { Borrow } from "../operations/transfer.js";

export function wholeSlot(body: Body | BodyRows, id: PlaceId): SlotId | null {
    design();
}

export function behind(body: Body | BodyRows, id: PlaceId): SlotId | null {
    design();
}

export function filled(rows: Body | BodyRows, operation: Operation): SlotId | null {
    design();
}

export interface FillSink {
    fill(this: mut<this>, slot: SlotId, by: OperationId, alias: boolean): void;
}

/** [lld]
 * Visit every operation that supplies a slot, including unpacking.
 * A mutable loan of the whole slot is an unknown write at its own site.
 * Consumers account for original inputs and captures independently.
 */
export function visitFills<Sink extends FillSink>(rows: BodyRows, sink: mut<Sink>): void {
    design();
}

export class Fillers {
    private readonly rows: borrow<BodyRows, body>;

    constructor(body: Body | BodyRows) {
        design();
    }

    original(slot: SlotId): boolean {
        design();
    }

    source(slot: SlotId): Id<OperationRow> | null {
        design();
    }

    only(slot: SlotId): Operation | null {
        design();
    }

    loan(slot: SlotId): Borrow | null {
        design();
    }

    lent(slot: SlotId): Borrow | null {
        design();
    }

    waitingLoan(slot: SlotId): Borrow | null {
        design();
    }

    waits(slot: SlotId): boolean {
        design();
    }

    begins(operation: Operation, inputs: InputRun, places: mut<IdList<Place>>): void {
        design();
    }
}

export function functionInput(rows: BodyRows, op: Operation): Taken | ModuleConstantId | null {
    design();
}

export function functionOrigin(
    rows: BodyRows,
    fillers: Fillers,
    value: Taken,
): Taken | ModuleConstantId | OperationId | null {
    design();
}
