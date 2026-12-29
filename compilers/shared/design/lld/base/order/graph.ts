/** [lld]
 * Data and work: `Graph`: edges between numbered nodes, and `spread`, which marks everything that marked nodes reach.
 *   The backends use it.
 * Excludes: what a node or a mark means
 */

import { design } from "../../design.js";
import type { mut, uint32 } from "../../platform/core.js";
import { Uint32Vector } from "../identity/uint32-vector.js";

export class Graph {
    constructor(count: uint32) {
        design();
    }

    // Append an isolated node without changing any previous number.
    addNode(this: mut<Graph>): void {
        design();
    }

    count(): uint32 {
        design();
    }

    connect(this: mut<Graph>, from: uint32, to: uint32): void {
        design();
    }

    first(node: uint32): uint32 {
        design();
    }
    next(edge: uint32): uint32 {
        design();
    }
    target(edge: uint32): uint32 {
        design();
    }

    spread(marks: mut<Uint32Vector>): void {
        design();
    }

    spreadExcept(marks: mut<Uint32Vector>, blocked: Uint32Vector | null): void {
        design();
    }
}
