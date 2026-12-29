/** [lld]
 * Owns: The rows of a body with the numbers that they get once the unused ones are gone
 * Excludes: Which rows are used
 */

import { design } from "../design.js";
import type { Block } from "../core/storage/block.js";
import type { BodyRows } from "../core/bodies/body.js";
import { Capture } from "../core/operations/build.js";
import type { ScopeId } from "../core/storage/marks.js";
import { type Operation, type OperationId } from "../core/operations/operation.js";
import { NamedElement } from "../core/operations/parts.js";
import { Place, type Step, type Taken } from "../core/storage/place.js";
import type { Pool } from "../core/storage/pool.js";
import type { Run, BodyPool } from "../core/storage/run.js";
import { Slot } from "../core/storage/slot.js";
import { type mut, type uint32 } from "../platform/core.js";
import type { Kept } from "./kept.js";
import type { Uses } from "./uses.js";

export class Renumbering {
    constructor(rows: BodyRows, uses: Uses, kept: Kept) {
        design();
    }

    scope(id: ScopeId): ScopeId {
        design();
    }

    slotsOf(pool: mut<Pool<BodyPool>>, run: Run<Slot, BodyPool>): Run<Slot, BodyPool> {
        design();
    }

    list(result: mut<BodyRows>, list: uint32): Block {
        design();
    }

    step(pool: mut<Pool<BodyPool>>, row: Step): Step {
        design();
    }

    placed(pool: mut<Pool<BodyPool>>, row: Place): Place {
        design();
    }

    input(value: Taken): Taken {
        design();
    }
    captured(row: Capture): Capture {
        design();
    }
    element(row: NamedElement): NamedElement {
        design();
    }

    operation(result: mut<BodyRows>, id: OperationId, op: Operation): Operation {
        design();
    }
}
