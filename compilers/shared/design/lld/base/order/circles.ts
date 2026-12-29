/** [lld]
 * Data and work: `Circles`: the groups of nodes of a graph that reach each other
 * Excludes: what a node or an edge means
 */

import { design } from "../../design.js";
import type { Graph } from "./graph.js";
import type { uint32 } from "../../platform/core.js";

export class Circles {
    constructor(graph: Graph) {
        design();
    }

    of(node: uint32): uint32 | null {
        design();
    }
}
