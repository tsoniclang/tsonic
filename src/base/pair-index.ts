import { Error, invalidRange, isUint32, type mut, type uint32 } from "../platform/core.js";
import { hashPair } from "../platform/words.js";
import { Uint32Vector, zeros } from "./uint32-vector.js";

// Up to this many rows a search from the first one is faster than a table.
const few: uint32 = 8;

function bucket(left: uint32, right: uint32, width: uint32): uint32 {
    return hashPair(left, right) & (width - 1);
}

export class PairIndex {
    // One more than the last row of each bucket, and for each row one more than the one before it. Zero ends a chain.
    // Both are empty while there are few rows.
    private heads: Uint32Vector;
    private links: Uint32Vector;
    private lefts: Uint32Vector;
    private rights: Uint32Vector;
    private values: Uint32Vector;

    constructor() {
        this.heads = new Uint32Vector(0xffff_ffff);
        this.links = new Uint32Vector(0xffff_ffff);
        this.lefts = new Uint32Vector(0xffff_ffff);
        this.rights = new Uint32Vector(0xffff_ffff);
        this.values = new Uint32Vector(0xffff_ffff);
    }

    count(): uint32 { return this.values.count(); }

    leftAt(row: uint32): uint32 { return this.lefts.at(row); }
    rightAt(row: uint32): uint32 { return this.rights.at(row); }

    lookup(left: uint32, right: uint32): uint32 | null {
        if (!isUint32(left) || !isUint32(right)) invalidRange("Invalid pair key");
        const width = this.heads.count();
        if (width === 0) return this.search(left, right);
        let link = this.heads.at(bucket(left, right, width));
        while (link !== 0) {
            const row = link - 1;
            if (this.lefts.at(row) === left && this.rights.at(row) === right) return this.values.at(row);
            link = this.links.at(row);
        }
        return null;
    }

    private search(left: uint32, right: uint32): uint32 | null {
        for (let row: uint32 = 0; row < this.count(); row += 1) {
            if (this.lefts.at(row) === left && this.rights.at(row) === right) return this.values.at(row);
        }
        return null;
    }

    private link(this: mut<PairIndex>, row: uint32): void {
        const index = bucket(this.lefts.at(row), this.rights.at(row), this.heads.count());
        this.links.append(this.heads.at(index));
        this.heads.replace(index, row + 1);
    }

    private spread(this: mut<PairIndex>, width: uint32): void {
        this.heads = zeros(width);
        this.links.clear();
        for (let row: uint32 = 0; row < this.count(); row += 1) this.link(row);
    }

    pop(this: mut<PairIndex>): void {
        const count = this.count();
        if (count === 0) invalidRange("Empty pair index");
        if (this.heads.count() !== 0) {
            const index = bucket(this.lefts.at(count - 1), this.rights.at(count - 1), this.heads.count());
            if (this.heads.at(index) !== count) throw new Error("Crossed bucket head");
            this.heads.replace(index, this.links.pop());
        }
        this.lefts.pop();
        this.rights.pop();
        this.values.pop();
    }

    insert(this: mut<PairIndex>, left: uint32, right: uint32, value: uint32): uint32 | null {
        if (!isUint32(value)) invalidRange("Invalid pair value");
        const existing = this.lookup(left, right);
        if (existing !== null) return existing;
        const row = this.count();
        this.values.append(value);
        this.lefts.append(left);
        this.rights.append(right);
        const width = this.heads.count();
        const room = width === 0 ? few : width;
        // The width stays a power of two.
        if (row === room && room < 0x8000_0000) this.spread(room * 2);
        else if (width !== 0) this.link(row);
        return null;
    }
}
