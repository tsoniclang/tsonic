import { invalidRange, move, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, exchangeRow, type List, popRow, rowAt, rowCount } from "../../platform/list.js";

// Most vectors stay short, so an empty one owns nothing but its list.
export class Uint32Vector {
    private rows: List<uint32>;
    private readonly limit: uint32;

    constructor(limit: uint32) {
        this.limit = limit;
        this.rows = createList<uint32>();
    }

    count(): uint32 {
        return rowCount(this.rows);
    }

    clear(this: mut<Uint32Vector>): void {
        this.truncate(0);
    }

    truncate(this: mut<Uint32Vector>, count: uint32): void {
        if (count > this.count()) {
            invalidRange("Invalid vector prefix");
        }
        while (this.count() > count) {
            popRow(this.rows);
        }
    }

    pop(this: mut<Uint32Vector>): uint32 {
        if (this.count() === 0) {
            invalidRange("Empty index stack");
        }
        return popRow(this.rows);
    }

    append(this: mut<Uint32Vector>, value: uint32): void {
        if (this.count() === this.limit) {
            invalidRange("No admitted row remaining");
        }
        appendRow(this.rows, value);
    }

    // Appends zeros until there are this many rows.
    extend(this: mut<Uint32Vector>, count: uint32): void {
        if (count > this.limit) {
            invalidRange("Invalid vector length");
        }
        for (let row = this.count(); row < count; row += 1) {
            appendRow(this.rows, 0);
        }
    }

    // The last row that is not above the number. The rows ascend, and the first one is not above it.
    last(value: uint32): uint32 {
        let first: uint32 = 0;
        let end = this.count();
        while (end - first > 1) {
            const width = end - first;
            const middle = first + (width - (width % 2)) / 2;
            if (this.at(middle) <= value) {
                first = middle;
            } else {
                end = middle;
            }
        }
        return first;
    }

    replace(this: mut<Uint32Vector>, index: uint32, value: uint32): void {
        exchangeRow(this.rows, index, value);
    }

    at(index: uint32): uint32 {
        return rowAt(this.rows, index);
    }
}

// One row for each identity of a domain whose size is known.
export function zeros(count: uint32): Uint32Vector {
    let result = new Uint32Vector(count);
    result.extend(count);
    return move(result);
}
