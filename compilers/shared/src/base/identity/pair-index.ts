import { Error, invalidRange, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, editRow, type List, popRow, rowAt, rowCount } from "../../platform/list.js";
import { hashPair } from "../../platform/words.js";
import { Uint32Vector, zeros } from "./uint32-vector.js";

// Up to this many rows a search from the first one is faster than a table.
const few: uint32 = 8;

function bucket(left: uint32, right: uint32, width: uint32): uint32 {
    return hashPair(left, right) & (width - 1);
}

class Pair {
    readonly left: uint32;
    readonly right: uint32;
    value: uint32;
    // One more than the previous row of this bucket. Zero ends a chain.
    prior: uint32;

    constructor(left: uint32, right: uint32, value: uint32) {
        this.left = left;
        this.right = right;
        this.value = value;
        this.prior = 0;
    }
}

export class PairIndex {
    private rows: List<Pair>;
    // One more than the last row of each bucket. Empty until the first spread.
    private heads: Uint32Vector;

    constructor() {
        this.rows = createList<Pair>();
        this.heads = new Uint32Vector(0);
    }

    count(): uint32 {
        return rowCount(this.rows);
    }

    leftAt(row: uint32): uint32 {
        return rowAt(this.rows, row).left;
    }
    rightAt(row: uint32): uint32 {
        return rowAt(this.rows, row).right;
    }
    valueAt(row: uint32): uint32 {
        return rowAt(this.rows, row).value;
    }

    replaceAt(this: mut<PairIndex>, row: uint32, value: uint32): void {
        let pair = editRow(this.rows, row);
        pair.value = value;
    }

    lookup(left: uint32, right: uint32): uint32 | null {
        const width = this.heads.count();
        if (width === 0) {
            for (let position: uint32 = 0; position < this.count(); position += 1) {
                const row = rowAt(this.rows, position);
                if (row.left === left && row.right === right) {
                    return row.value;
                }
            }
            return null;
        }
        let link = this.heads.at(bucket(left, right, width));
        while (link !== 0) {
            const row = rowAt(this.rows, link - 1);
            if (row.left === left && row.right === right) {
                return row.value;
            }
            link = row.prior;
        }
        return null;
    }

    private link(this: mut<PairIndex>, position: uint32): void {
        let row: mut<Pair> = editRow(this.rows, position);
        const index = bucket(row.left, row.right, this.heads.count());
        row.prior = this.heads.at(index);
        this.heads.replace(index, position + 1);
    }

    private spread(this: mut<PairIndex>, width: uint32): void {
        this.heads = zeros(width);
        for (let position: uint32 = 0; position < this.count(); position += 1) {
            this.link(position);
        }
    }

    pop(this: mut<PairIndex>): void {
        const count = this.count();
        if (count === 0) {
            invalidRange("Empty pair index");
        }
        const width = this.heads.count();
        if (width !== 0) {
            const row = rowAt(this.rows, count - 1);
            const index = bucket(row.left, row.right, width);
            if (this.heads.at(index) !== count) {
                throw new Error("The last pair is not at the head of its bucket");
            }
            this.heads.replace(index, row.prior);
        }
        popRow(this.rows);
    }

    insert(this: mut<PairIndex>, left: uint32, right: uint32, value: uint32): uint32 | null {
        const existing = this.lookup(left, right);
        if (existing !== null) {
            return existing;
        }
        const row = this.count();
        appendRow(this.rows, new Pair(left, right, value));
        const width = this.heads.count();
        const room = width === 0 ? few : width;
        // The width stays a power of two.
        if (row === room && room < 0x8000_0000) {
            this.spread(room * 2);
        } else if (width !== 0) {
            this.link(row);
        }
        return null;
    }
}
