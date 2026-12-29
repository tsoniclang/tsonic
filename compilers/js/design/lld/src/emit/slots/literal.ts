import { design } from "../../../design.js";
import type { Operation, OperationId } from "@core/operations/operation";
import type { SlotId } from "@core/storage/slot";
import { type uint32 } from "@platform/core";
import type { Outline } from "@program/rows/outline";
import type { ActionReads } from "./actions.js";
import type { Levels } from "./levels.js";
import type { Source } from "../frame/source.js";

export function finished(operation: Operation): SlotId | null {
    design();
}

export class Literals {
    constructor(source: Source, needs: ActionReads, levels: Levels, outline: Outline) {
        design();
    }

    has(id: OperationId): boolean {
        design();
    }
    reordered(end: OperationId): boolean {
        design();
    }
    fieldAt(end: OperationId, index: uint32): uint32 {
        design();
    }
}
