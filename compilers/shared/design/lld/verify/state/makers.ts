/** [lld]
 * Owns: Which operation has made a loan, if several could, and which of them is broken
 * Excludes: Findings
 */

import { design } from "../../design.js";
import type { OperationId } from "../../core/operations/operation.js";
import type { RegionId } from "../../flow/regions.js";
import type { mut, uint32 } from "../../platform/core.js";
import type { Entry } from "./entries.js";
import type { SupportId, Supports } from "./supports.js";

export class Makers {
    constructor() {
        design();
    }

    made(
        this: mut<Makers>,
        supports: Supports,
        cell: RegionId,
        support: SupportId,
        source: RegionId,
        by: OperationId,
    ): void {
        design();
    }

    inherit(this: mut<Makers>, cell: RegionId, entry: Entry, source: RegionId, parent: Entry): void {
        design();
    }

    broken(this: mut<Makers>, cell: RegionId, operation: uint32, entry: Entry): void {
        design();
    }

    maker(cell: RegionId, broken: OperationId): OperationId | null {
        design();
    }
}
