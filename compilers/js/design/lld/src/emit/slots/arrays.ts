import { design } from "../../../design.js";
import type { OperationId } from "@core/operations/operation";
import { type SlotId } from "@core/storage/slot";
import { type uint32 } from "@platform/core";
import type { Source } from "../frame/source.js";

export class ExactBuilds {
    constructor(source: Source) {
        design();
    }

    length(id: OperationId): uint32 {
        design();
    }
    index(id: OperationId): SlotId | null {
        design();
    }
}
