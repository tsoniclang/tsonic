import type { ImplicitlyCopyable, uint32 } from "@platform/core";

// Consecutive identities in the pool of one row type.
export class Run<Row> implements ImplicitlyCopyable {
    readonly first: uint32;
    readonly count: uint32;

    constructor(first: uint32, count: uint32) {
        this.first = first;
        this.count = count;
    }
}
