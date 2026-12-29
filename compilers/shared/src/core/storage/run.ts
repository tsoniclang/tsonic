import type { ImplicitlyCopyable, uint32 } from "../../platform/core.js";

// Consecutive identities in the pool that belongs to one row type.
export class Run<Row> implements ImplicitlyCopyable {
    readonly first: uint32;
    readonly count: uint32;

    constructor(first: uint32, count: uint32) {
        this.first = first;
        this.count = count;
    }
}
