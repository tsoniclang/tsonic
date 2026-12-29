import { Id } from "../../base/identity/id.js";
import type { ImplicitlyCopyable, uint32 } from "../../platform/core.js";
import type { Node, NodeId } from "./node.js";

// A file acquires a program position only after resolving its imports.
// Relative edges survive that placement unchanged.
export class Child implements ImplicitlyCopyable {
    readonly offset: uint32;

    constructor(offset: uint32) {
        this.offset = offset;
    }

    of(parent: NodeId): NodeId {
        return new Id<Node>(parent.position + this.offset);
    }
}

export class Siblings implements ImplicitlyCopyable {
    readonly first: uint32;
    readonly count: uint32;

    constructor(first: uint32, count: uint32) {
        this.first = first;
        this.count = count;
    }
}
