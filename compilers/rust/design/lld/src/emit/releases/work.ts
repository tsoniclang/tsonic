import type { EndWork } from "../../tree/work.js";
/** [lld]
 * Owns: Typed queues for recursive owner destruction.
 * Consume blocks and cells with into_inner before visiting their payload in the same queue.
 * Excludes: Reading verification instructions or deciding program behavior.
 */

import { design } from "../../../design.js";
import type { mut, uint32 } from "@platform/core";
import type { Tree } from "../../tree/tree.js";
import type { Type } from "../../tree/type.js";
import { type Queue } from "../../tree/work.js";

export function job(tree: mut<Tree>, group: Queue, type: Type, action: EndWork): uint32 {
    design();
}
