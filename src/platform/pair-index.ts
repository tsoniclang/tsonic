import { isUint32, type mut, type uint32 } from "./core.js";
import { Uint32Vector } from "./uint32-vector.js";

function bucket(left: uint32, right: uint32, width: uint32): uint32 {
    const mixed = Math.imul(left, 0x9e3779b1) ^ Math.imul(right, 0x85ebca77);
    return (mixed ^ (mixed >>> 16)) & (width - 1);
}

export class PairIndex {
    private heads = new Uint32Array(0);
    private lefts = new Uint32Vector(0xffff_ffff);
    private rights = new Uint32Vector(0xffff_ffff);
    private values = new Uint32Vector(0xffff_ffff);
    private links = new Uint32Vector(0xffff_ffff);

    count(): uint32 { return this.values.count(); }

    lookup(left: uint32, right: uint32): uint32 | null {
        if (!isUint32(left) || !isUint32(right)) throw new RangeError("Invalid pair key");
        if (this.heads.length === 0) return null;
        let link = this.heads[bucket(left, right, this.heads.length)];
        if (link === undefined) throw new Error("Invalid pair bucket");
        while (link !== 0) {
            const row = link - 1;
            if (this.lefts.at(row) === left && this.rights.at(row) === right) return this.values.at(row);
            link = this.links.at(row);
        }
        return null;
    }

    private link(this: mut<PairIndex>, row: uint32, left: uint32, right: uint32): void {
        const index = bucket(left, right, this.heads.length);
        const head = this.heads[index];
        if (head === undefined) throw new Error("Invalid pair bucket");
        this.links.append(head);
        this.heads[index] = row + 1;
    }

    pop(this: mut<PairIndex>): void {
        const count = this.count();
        if (count === 0) throw new RangeError("Empty pair index");
        const row = count - 1;
        const index = bucket(this.lefts.at(row), this.rights.at(row), this.heads.length);
        if (this.heads[index] !== count) throw new Error("Crossed bucket head");
        this.heads[index] = this.links.pop();
        this.lefts.pop();
        this.rights.pop();
        this.values.pop();
    }

    insert(this: mut<PairIndex>, left: uint32, right: uint32, value: uint32): uint32 | null {
        if (!isUint32(value)) throw new RangeError("Invalid pair value");
        const existing = this.lookup(left, right);
        if (existing !== null) return existing;
        const row = this.count();
        if (row === this.heads.length && row < 0x8000_0000) {
            this.heads = new Uint32Array(Math.max(8, row * 2));
            this.links.clear();
            for (let position = 0; position < row; position += 1) {
                this.link(position, this.lefts.at(position), this.rights.at(position));
            }
        }
        this.values.append(value);
        this.lefts.append(left);
        this.rights.append(right);
        this.link(row, left, right);
        return null;
    }
}
