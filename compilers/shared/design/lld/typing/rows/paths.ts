/** [lld]
 * Owns: Map source places to regions, including fields by name, and identify stable paths
 * Excludes: Which paths are reachable
 */

import { design } from "../../design.js";
import { type RegionId, Regions } from "../../flow/regions.js";
import { type mut, type uint32 } from "../../platform/core.js";
import { type ExpressionId, type Meaning } from "./expressions.js";
import type { LocalId } from "./locals.js";

export class Places {
    regions: Regions;

    constructor() {
        design();
    }

    discardFrom(this: mut<Places>, count: uint32): void {
        design();
    }

    at(id: ExpressionId): RegionId | null {
        design();
    }

    local(id: LocalId): RegionId | null {
        design();
    }

    stable(id: ExpressionId): RegionId | null {
        design();
    }

    field(this: mut<Places>, name: string): uint32 {
        design();
    }

    nameOf(field: uint32): string {
        design();
    }

    lesson(this: mut<Places>, base: ExpressionId, name: uint32): RegionId | null {
        design();
    }

    record(this: mut<Places>, id: ExpressionId, meaning: Meaning): void {
        design();
    }
}
