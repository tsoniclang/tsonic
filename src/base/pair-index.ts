import { Error, invalidRange, isUint32, type mut, type uint32 } from "../platform/core.js";
import { Uint32Vector } from "./uint32-vector.js";
import { allocateWords, hashPair, readWord, wordCapacity, type Words, writeWord } from "../platform/words.js";

function bucket(left: uint32, right: uint32, width: uint32): uint32 {
    return hashPair(left, right) & (width - 1);
}

export class PairIndex {
    private heads: Words;
    private lefts: Uint32Vector;
    private rights: Uint32Vector;
    private values: Uint32Vector;
    private links: Uint32Vector;

    constructor() {
        this.heads = allocateWords(0);
        this.lefts = new Uint32Vector(0xffff_ffff);
        this.rights = new Uint32Vector(0xffff_ffff);
        this.values = new Uint32Vector(0xffff_ffff);
        this.links = new Uint32Vector(0xffff_ffff);
    }

    count(): uint32 { return this.values.count(); }

    leftAt(row: uint32): uint32 { return this.lefts.at(row); }
    rightAt(row: uint32): uint32 { return this.rights.at(row); }

    lookup(left: uint32, right: uint32): uint32 | null {
        if (!isUint32(left) || !isUint32(right)) invalidRange("Invalid pair key");
        const width = wordCapacity(this.heads);
        if (width === 0) return null;
        let link = readWord(this.heads, bucket(left, right, width));
        while (link !== 0) {
            const row = link - 1;
            if (this.lefts.at(row) === left && this.rights.at(row) === right) return this.values.at(row);
            link = this.links.at(row);
        }
        return null;
    }

    private link(this: mut<PairIndex>, row: uint32, left: uint32, right: uint32): void {
        const index = bucket(left, right, wordCapacity(this.heads));
        this.links.append(readWord(this.heads, index));
        writeWord(this.heads, index, row + 1);
    }

    pop(this: mut<PairIndex>): void {
        const count = this.count();
        if (count === 0) invalidRange("Empty pair index");
        const row = count - 1;
        const index = bucket(this.lefts.at(row), this.rights.at(row), wordCapacity(this.heads));
        if (readWord(this.heads, index) !== count) throw new Error("Crossed bucket head");
        writeWord(this.heads, index, this.links.pop());
        this.lefts.pop();
        this.rights.pop();
        this.values.pop();
    }

    insert(this: mut<PairIndex>, left: uint32, right: uint32, value: uint32): uint32 | null {
        if (!isUint32(value)) invalidRange("Invalid pair value");
        const existing = this.lookup(left, right);
        if (existing !== null) return existing;
        const row = this.count();
        if (row === wordCapacity(this.heads) && row < 0x8000_0000) {
            this.heads = allocateWords(row === 0 ? 8 : row * 2);
            this.links.clear();
            for (let position: uint32 = 0; position < row; position += 1) {
                const first = this.lefts.at(position);
                const second = this.rights.at(position);
                this.link(position, first, second);
            }
        }
        this.values.append(value);
        this.lefts.append(left);
        this.rights.append(right);
        this.link(row, left, right);
        return null;
    }
}
