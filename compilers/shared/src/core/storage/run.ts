import type { ImplicitlyCopyable, uint32 } from "../../platform/core.js";

// Family and Row are phantom parameters. Only the two offsets are stored.
export class BodyPool {}
export class VerifiedPool {}
export class ProgramPool {}
export class ReadPool {}
export class DirectRows {}

export class Run<Row, Family> implements ImplicitlyCopyable {
    readonly first: uint32;
    readonly count: uint32;

    constructor(first: uint32, count: uint32) {
        this.first = first;
        this.count = count;
    }
}
