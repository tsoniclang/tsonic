import { design } from "../../../design.js";
import { type ActionId } from "@core/bodies/release";
import type { Verified } from "@core/bodies/verified";
import type { OperationId } from "@core/operations/operation";
import type { SlotId } from "@core/storage/slot";
import type { Outline } from "@program/rows/outline";
import type { Projection } from "@program/targets/control/releases";
import { type uint32 } from "@platform/core";

export class ActionReads {
    constructor(code: Verified, projection: Projection, outline: Outline) {
        design();
    }

    at(id: OperationId, slot: SlotId): boolean {
        design();
    }

    first(id: OperationId): uint32 {
        design();
    }
    after(id: OperationId): uint32 {
        design();
    }
    action(index: uint32): ActionId {
        design();
    }
}
