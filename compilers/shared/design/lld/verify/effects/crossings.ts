/** [lld]
 * Owns: The loans inside of owned inputs that each slot holds at a suspension
 * Excludes: Whether the slot is needed later
 */

import { design } from "../../design.js";
import { Id } from "../../base/identity/id.js";
import type { OperationId } from "../../core/operations/operation.js";
import { type mut, type uint32 } from "../../platform/core.js";
import { Crossing, type Entry } from "../state/entries.js";

export class Crossings {
    constructor() {
        design();
    }

    any(): boolean {
        design();
    }

    note(this: mut<Crossings>, grant: Id<Entry>, cut: OperationId, input: uint32): Id<Crossing> {
        design();
    }

    require(this: mut<Crossings>, id: Id<Crossing>): void {
        design();
    }

    count(): uint32 {
        design();
    }
    at(row: uint32): Crossing {
        design();
    }
}
