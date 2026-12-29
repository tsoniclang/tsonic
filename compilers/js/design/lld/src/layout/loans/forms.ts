import { design } from "../../../design.js";
import type { LoanFlow } from "@program/loans/flow";
import type { CallSignature } from "@core/storage/signature";
import type { Program } from "@program/rows/program";
import type { SlotId } from "@core/storage/slot";
import type { InstanceId } from "@core/storage/key";
import type { Selection } from "@program/targets/selection/selection";
import { type borrow, type uint32 } from "@platform/core";

export function takesPlace(program: Program, signature: CallSignature, position: uint32): boolean {
    design();
}

export function returnsPlace(program: Program, signature: CallSignature): boolean {
    design();
}

export class ObjectInputs {
    private readonly flow: borrow<LoanFlow, selected>;

    constructor(program: Program, selected: Selection) {
        design();
    }

    node(body: uint32, slot: SlotId): uint32 {
        design();
    }

    direct(body: uint32, slot: SlotId): boolean {
        design();
    }

    at(program: Program, id: InstanceId, position: uint32): boolean {
        design();
    }
}
