import { wrappingAdd, wrappingMultiply, wrappingNegate } from "lang:arithmetic";
import { little } from "./bits";

// XXH64, seed zero. A Zstandard trailer stores only the low 32 bits.
const p1: uint64 = 0x9e3779b185ebca87;
const p2: uint64 = 0xc2b2ae3d27d4eb4f;
const p3: uint64 = 0x165667b19e3779f9;
const p4: uint64 = 0x85ebca77c2b2ae63;
const p5: uint64 = 0x27d4eb2f165667c5;

function rotate(value: uint64, width: uint32): uint64 {
    return (value << width) | (value >> (64 - width));
}

function step(accumulator: uint64, word: uint64): uint64 {
    return wrappingMultiply(rotate(wrappingAdd(accumulator, wrappingMultiply(word, p2)), 31), p1);
}

function merge(accumulator: uint64, word: uint64): uint64 {
    return wrappingAdd(wrappingMultiply(accumulator ^ step(0, word), p1), p4);
}

function word(bytes: Slice<uint8>, at: uint32): uint64 {
    return uint64(little(bytes, at, 4)) | (uint64(little(bytes, at + 4, 4)) << 32);
}

export class Checksum {
    private a: uint64;
    private b: uint64;
    private c: uint64;
    private d: uint64;
    private tail: uint8[];

    constructor() {
        this.a = wrappingAdd(p1, p2);
        this.b = p2;
        this.c = 0;
        this.d = wrappingNegate(p1);
        this.tail = [];
    }

    update(this: mut<Checksum>, bytes: Slice<uint8>): void {
        for (const byte of bytes) {
            this.tail.push(byte);
            if (this.tail.len() !== 32) {
                continue;
            }
            this.a = step(this.a, word(this.tail, 0));
            this.b = step(this.b, word(this.tail, 8));
            this.c = step(this.c, word(this.tail, 16));
            this.d = step(this.d, word(this.tail, 24));
            this.tail.clear();
        }
    }

    finish(size: uint64): uint32 {
        let value = p5;
        if (size >= 32) {
            value = wrappingAdd(
                wrappingAdd(wrappingAdd(rotate(this.a, 1), rotate(this.b, 7)), rotate(this.c, 12)),
                rotate(this.d, 18),
            );
            value = merge(merge(merge(merge(value, this.a), this.b), this.c), this.d);
        }
        value = wrappingAdd(value, size);
        let at: uint32 = 0;
        while (at + 8 <= this.tail.len()) {
            value = wrappingAdd(wrappingMultiply(rotate(value ^ step(0, word(this.tail, at)), 27), p1), p4);
            at += 8;
        }
        if (at + 4 <= this.tail.len()) {
            value = wrappingAdd(
                wrappingMultiply(rotate(value ^ wrappingMultiply(uint64(little(this.tail, at, 4)), p1), 23), p2),
                p3,
            );
            at += 4;
        }
        while (at < this.tail.len()) {
            value = wrappingMultiply(rotate(value ^ wrappingMultiply(uint64(this.tail[at]), p5), 11), p1);
            at += 1;
        }
        value = wrappingMultiply(value ^ (value >> 33), p2);
        value = wrappingMultiply(value ^ (value >> 29), p3);
        return uint32(value ^ (value >> 32));
    }
}
