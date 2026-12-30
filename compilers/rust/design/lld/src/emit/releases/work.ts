/** [lld]
 * Owns: Typed queues for recursive owner destruction.
 * Excludes: Reading verification instructions or deciding program behavior.
 */

import { design } from "../../../design.js";
import type { mut, uint32 } from "@platform/core";
import type { Tree } from "../../tree/tree.js";
import type { Type } from "../../tree/type.js";
import { type Queue } from "../../tree/work.js";

export function job(tree: mut<Tree>, group: Queue, type: Type, action: string): uint32 {
    design();
}
