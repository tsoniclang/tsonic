import { design } from "../../../design.js";
import { type MachineOp } from "@core/operations/machine";
import type { Body } from "@core/bodies/body";
import { type Verified } from "@core/bodies/verified";
import type { Operation } from "@core/operations/operation";
import type { PlaceId } from "@core/storage/place";
import { type SlotId } from "@core/storage/slot";

export function temporary(rows: Body, id: SlotId): boolean {
    design();
}

export function changesElements(operation: MachineOp): boolean {
    design();
}

export function replacedBy(rows: Body, operation: Operation): SlotId | null {
    design();
}

export class PlaceLoans {
    constructor(code: Verified) {
        design();
    }

    at(slot: SlotId): PlaceId | null {
        design();
    }
}
