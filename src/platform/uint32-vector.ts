import { isUint32, type mut, type uint32 } from "./core.js";

export class Uint32Vector {
    private storage = new Uint32Array(0);
    private used = 0;
    private readonly limit: uint32;

    constructor(limit: uint32) {
        if (!isUint32(limit)) throw new RangeError("Invalid vector limit");
        this.limit = limit;
    }

    count(): uint32 {
        return this.used;
    }

    clear(this: mut<Uint32Vector>): void {
        this.used = 0;
    }

    pop(this: mut<Uint32Vector>): uint32 {
        if (this.used === 0) throw new RangeError("Empty index stack");
        const value = this.at(this.used - 1);
        this.used -= 1;
        return value;
    }

    reserve(this: mut<Uint32Vector>, count: uint32): boolean {
        if (!isUint32(count) || count > this.limit) return false;
        if (count > this.storage.length) {
            const next = new Uint32Array(count);
            next.set(this.storage.subarray(0, this.used));
            this.storage = next;
        }
        return true;
    }

    append(this: mut<Uint32Vector>, value: uint32): void {
        if (!isUint32(value)) throw new RangeError("Invalid unsigned row");
        if (this.used === this.limit) throw new RangeError("No admitted row remaining");
        if (this.used === this.storage.length) {
            const growth = Math.min(this.limit - this.used, Math.max(8, this.used));
            if (!this.reserve(this.used + growth)) throw new Error("Invalid admitted capacity");
        }
        this.storage[this.used] = value;
        this.used += 1;
    }

    replace(this: mut<Uint32Vector>, index: uint32, value: uint32): void {
        if (!isUint32(index) || index >= this.used || !isUint32(value)) throw new RangeError("Invalid row replacement");
        this.storage[index] = value;
    }

    at(index: uint32): uint32 {
        if (!isUint32(index) || index >= this.used) throw new RangeError("Invalid row ordinal");
        const value = this.storage[index];
        if (value === undefined) throw new Error("Missing admitted row");
        return value;
    }
}
