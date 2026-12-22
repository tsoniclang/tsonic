import { Error, invalidRange, isUint32, type mut, type uint32 } from "../platform/core.js";
import { allocateWords, growWords, readWord, wordCapacity, type Words, writeWord } from "../platform/words.js";

export class Uint32Vector {
    private storage: Words;
    private used: uint32;
    private readonly limit: uint32;

    constructor(limit: uint32) {
        if (!isUint32(limit)) invalidRange("Invalid vector limit");
        this.limit = limit;
        this.storage = allocateWords(0);
        this.used = 0;
    }

    count(): uint32 {
        return this.used;
    }

    clear(this: mut<Uint32Vector>): void {
        this.used = 0;
    }

    truncate(this: mut<Uint32Vector>, count: uint32): void {
        if (!isUint32(count) || count > this.used) invalidRange("Invalid vector prefix");
        this.used = count;
    }

    pop(this: mut<Uint32Vector>): uint32 {
        if (this.used === 0) invalidRange("Empty index stack");
        const value = this.at(this.used - 1);
        this.used -= 1;
        return value;
    }

    reserve(this: mut<Uint32Vector>, count: uint32): boolean {
        if (!isUint32(count) || count > this.limit) return false;
        if (count > wordCapacity(this.storage)) this.storage = growWords(this.storage, this.used, count);
        return true;
    }

    append(this: mut<Uint32Vector>, value: uint32): void {
        if (!isUint32(value)) invalidRange("Invalid unsigned row");
        if (this.used === this.limit) invalidRange("No admitted row remaining");
        if (this.used === wordCapacity(this.storage)) {
            const remaining = this.limit - this.used;
            const wanted: uint32 = this.used < 8 ? 8 : this.used;
            const growth = remaining < wanted ? remaining : wanted;
            const capacity = this.used + growth;
            if (!this.reserve(capacity)) throw new Error("Invalid admitted capacity");
        }
        writeWord(this.storage, this.used, value);
        this.used += 1;
    }

    replace(this: mut<Uint32Vector>, index: uint32, value: uint32): void {
        if (!isUint32(index) || index >= this.used || !isUint32(value)) invalidRange("Invalid row replacement");
        writeWord(this.storage, index, value);
    }

    at(index: uint32): uint32 {
        if (!isUint32(index) || index >= this.used) invalidRange("Invalid row ordinal");
        return readWord(this.storage, index);
    }
}
