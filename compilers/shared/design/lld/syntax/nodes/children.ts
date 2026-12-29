/** [lld]
 * Data and work: `Child(offset).of(parent)` and `Siblings(first, count)`
 * Excludes: absolute file placement
 */

import { design } from "../../design.js";
import type { ImplicitlyCopyable, uint32 } from "../../platform/core.js";
import type { NodeId } from "./node.js";

export class Child implements ImplicitlyCopyable {
    readonly offset: uint32;

    constructor(offset: uint32) {
        design();
    }

    of(parent: NodeId): NodeId {
        design();
    }
}

export class Siblings implements ImplicitlyCopyable {
    readonly first: uint32;
    readonly count: uint32;

    constructor(first: uint32, count: uint32) {
        design();
    }
}
