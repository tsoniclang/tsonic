import type { ImplicitlyCopyable, uint32 } from "../../platform/core.js";

// Operations in the order in which they run. An operation can contain blocks, so a block does not name their type.
export class Block implements ImplicitlyCopyable {
    readonly first: uint32;
    readonly count: uint32;

    constructor(first: uint32, count: uint32) {
        this.first = first;
        this.count = count;
    }
}
