import { invalidRange, isUint32, type ImplicitlyCopyable, type uint32 } from "../platform/core.js";

// The row type distinguishes equal positions in unrelated tables at compile time.
export class Id<Row> implements ImplicitlyCopyable {
    readonly position: uint32;

    constructor(position: uint32) {
        if (!isUint32(position)) invalidRange("Invalid row position");
        this.position = position;
    }

    index(): uint32 { return this.position; }

    same(other: Id<Row>): boolean { return this.position === other.position; }
}
