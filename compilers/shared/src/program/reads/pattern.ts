import type { Body } from "../../core/bodies/body.js";
import type { OperationId } from "../../core/operations/operation.js";
import { UnpackList } from "../../core/operations/parts.js";
import type { SlotId } from "../../core/storage/slot.js";
import { type borrow, Error, type ImplicitlyCopyable, is, type origins, type uint32 } from "../../platform/core.js";

// Symbolic bounds are clipped to the original count by the writer.
// An open upper bound is that count, including on a fixed array.
export class Interval implements ImplicitlyCopyable {
    readonly first: uint32;
    readonly after: uint32 | null;
    readonly destination: SlotId | null;

    constructor(first: uint32, after: uint32 | null, destination: SlotId | null) {
        this.first = first;
        this.after = after;
        this.destination = destination;
    }
}

// The gap before each named item, the final gap and an optional tail.
// Reading in reverse order uses the same indices and no extra table.
export class Pattern {
    private readonly source: borrow<Body, body>;
    private readonly row: UnpackList;

    constructor(body: Body, row: UnpackList) {
        this.source = body;
        this.row = row;
    }

    count(): uint32 {
        return this.row.others.tail === null ? this.row.named.count + 1 : this.row.named.count + 2;
    }

    private index(i: uint32): uint32 {
        return this.source.element(this.source.at(this.row.named, i)).position;
    }

    at(i: uint32): Interval {
        if (i >= this.count()) {
            throw new Error("No such pattern interval");
        }
        const names = this.row.named.count;
        const tail = this.row.others.tail;
        if (i > names) {
            return new Interval(this.row.width, null, tail);
        }
        const first: uint32 = i === 0 ? 0 : this.index(i - 1) + 1;
        const after = i < names ? this.index(i) : tail === null ? null : this.row.width;
        return new Interval(first, after, this.row.others.skipped);
    }
}

export function pattern(body: Body, operation: OperationId): origins<Pattern, body> {
    const row = body.row(operation).operation;
    if (!is<UnpackList>(row)) {
        throw new Error("A list pattern needs an UnpackList");
    }
    return new Pattern(body, row);
}
