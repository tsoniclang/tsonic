import { Bytes } from "./bytes";

function locate(b: Bytes, pe: uint32, address: uint32, length: uint32): uint32 {
    const sections = pe + 24 + b.word(pe + 20);
    const count = b.word(pe + 6);
    b.check(sections, count * 40);
    for (let i: uint32 = 0; i < count; i += 1) {
        const row = sections + i * 40;
        const base = b.long(row + 12);
        const size = b.long(row + 16);
        if (address < base || address - base >= size) {
            continue;
        }
        const delta = address - base;
        if (length > size - delta) {
            break;
        }
        const start = b.long(row + 20);
        b.check(start, size);
        return start + delta;
    }
    throw new Error("Unmapped CLI address");
}

export class Image {
    readonly start: uint32;
    readonly length: uint32;
    constructor(b: Bytes) {
        if (b.word(0) !== 23117) {
            throw new Error("Missing DOS header");
        }
        const pe = b.long(60);
        b.check(pe, 26);
        if (b.long(pe) !== 17744) {
            throw new Error("Missing PE header");
        }
        const magic = b.word(pe + 24);
        if (magic !== 267 && magic !== 523) {
            throw new Error("Unknown optional header");
        }
        const index: uint32 = magic === 267 ? 96 : 112;
        if (b.word(pe + 20) < index + 120 || b.long(pe + 20 + index) < 15) {
            throw new Error("Missing CLI directory");
        }
        const cli = locate(b, pe, b.long(pe + 24 + index + 112), 16);
        this.length = b.long(cli + 12);
        this.start = locate(b, pe, b.long(cli + 8), this.length);
        if (this.length < 20 || b.long(this.start) !== 1112167234) {
            throw new Error("Missing CLI metadata");
        }
    }
}
