import { design } from "../../../design.js";
import type { OperationId } from "@core/operations/operation";
import { type Use, type Verified } from "@core/bodies/verified";
import type { SlotId } from "@core/storage/slot";

export function inputSlot(code: Verified, use: Use): SlotId | null {
    design();
}

export function replaces(code: Verified, id: OperationId): boolean {
    design();
}
