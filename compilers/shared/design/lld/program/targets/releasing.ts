/** [lld]
 * Owns: Combine end facts with the storage work of a writer
 * Read type contents and end failures through the same selected Facts.
 * Excludes: Choosing the checked end
 */

import { design } from "../../design.js";
import { type Uint32Vector } from "../../base/identity/uint32-vector.js";
import { type uint32 } from "../../platform/core.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { Program } from "../rows/program.js";
import type { Facts } from "./selection/facts.js";

/** [lld]
 * Classify the selected work after a writer has excluded native ends.
 * Native nodes and the paths below them contribute nothing. For planned
 * work compare operation, hook and failure convention, executor, recursive
 * delivery and the ordered paths to surviving owned children. Preserve
 * field positions, conditional arm identity in the retained union,
 * elements, payloads, deliveries and captures. A common optional payload
 * is independent of its tag in the closed substitution.
 *
 * Start with one class per admitted operation. Split by each node's own work and
 * the previous classes of its children until stable. Each pass respects
 * all previous splits. This covers recursive plans without a depth limit.
 * Zero remains native. Keep the writer's marks and selection unchanged.
 */
export function releasePaths(
    program: Program,
    selected: Facts,
    sources: Uint32Vector,
    planned: Uint32Vector,
): Uint32Vector {
    design();
}

export class Releasing {
    constructor(program: Program, selected: Facts, own: Uint32Vector) {
        design();
    }

    has(type: TypeId): boolean {
        design();
    }

    throws(type: TypeId): boolean {
        design();
    }
    hookThrows(type: TypeId): boolean {
        design();
    }
    group(type: TypeId): uint32 | null {
        design();
    }
}
