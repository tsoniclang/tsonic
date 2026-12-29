import { design } from "../../../design.js";
import type { SlotAccess } from "@program/reads/slot-access";
import { type Statement } from "../../tree/statement.js";
import type { Routine } from "../../tree/routine.js";

export function uses(last: mut<Map<uint32, uint32>>, index: uint32, item: Statement): void {
    design();
}

export function producedSlot(item: Statement): uint32 | null {
    design();
}

export function places(access: SlotAccess, row: mut<Routine>): void {
    design();
}
