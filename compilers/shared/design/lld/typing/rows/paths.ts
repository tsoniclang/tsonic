/** [lld]
 * Owns: Map source places to regions, including fields by name, and identify stable paths
 * Excludes: Which paths are reachable
 */

import type { ScopeId } from "../../types/formation/bounds.js";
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

    // [lld] At refinement keep the evidence scope only for a read with a
    // [lld] place-specific premise. Rewind it with that expression.
    observe(this: mut<Places>, id: ExpressionId, scope: ScopeId): void {
        design();
    }

    scope(id: ExpressionId): ScopeId | null {
        design();
    }

    field(this: mut<Places>, name: string): uint32 {
        design();
    }

    nameOf(field: uint32): string {
        design();
    }

    record(this: mut<Places>, id: ExpressionId, meaning: Meaning): void {
        design();
    }
}
