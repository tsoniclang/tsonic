import type { ImplicitlyCopyable, uint32 } from "@platform/core";

// The statements of a block, stored by the tree. A function body belongs to
// an expression, so a block does not name the type of its statements.
export class Block implements ImplicitlyCopyable {
    readonly first: uint32;
    readonly count: uint32;

    constructor(first: uint32, count: uint32) {
        this.first = first;
        this.count = count;
    }
}
