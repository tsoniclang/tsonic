import { design } from "../../../design.js";
import type { SlotId } from "@core/storage/slot";
import { type mut, type uint32 } from "@platform/core";
import type { ExpressionId } from "./expression.js";

export class Storage {
    constructor(slots: uint32) {
        design();
    }

    place(this: mut<Storage>, slot: SlotId, home: ExpressionId): void {
        design();
    }
    setKey(this: mut<Storage>, slot: SlotId, key: ExpressionId): void {
        design();
    }

    setBox(this: mut<Storage>, slot: SlotId, box: ExpressionId): void {
        design();
    }

    has(slot: SlotId): boolean {
        design();
    }
    home(slot: SlotId): ExpressionId {
        design();
    }
    key(slot: SlotId): ExpressionId {
        design();
    }

    box(slot: SlotId): ExpressionId {
        design();
    }
}
