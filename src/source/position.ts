import type { ImplicitlyCopyable, uint32 } from "../platform/core.js";

export class Position implements ImplicitlyCopyable {
    readonly line: uint32;
    readonly column: uint32;

    constructor(line: uint32, column: uint32) {
        this.line = line;
        this.column = column;
    }
}

export class BeyondScan implements ImplicitlyCopyable {
    readonly limit: uint32;

    constructor(limit: uint32) { this.limit = limit; }
}

export type LineLookup = Position | BeyondScan;
