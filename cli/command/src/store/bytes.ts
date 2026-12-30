// The numbers and texts in the content of an entry.
// Design: Shared HLD, writers.md, "Reusing native inspection documents".
import { fromBytes, toBytes } from "common:text";

/** Adds a number in as few bytes as it needs. */
export function append(out: mut<uint8[]>, value: uint32): void {
    let rest = value;
    while (rest >= 128) {
        out.push(uint8((rest & 127) | 128));
        rest >>= 7;
    }
    out.push(uint8(rest));
}

/** Adds the length of a text and its bytes. */
export function appendText(out: mut<uint8[]>, text: string): void {
    const bytes = toBytes(text);
    append(out, bytes.len());
    for (const byte of bytes) {
        out.push(byte);
    }
}

/** Reads what `append` and `appendText` wrote. Fails at a damaged or missing part. */
export class Bytes {
    private readonly data: uint8[];
    private at: uint32;

    constructor(data: owned<uint8[]>) {
        this.data = move(data);
        this.at = 0;
    }

    number(this: mut<Bytes>): uint32 {
        let value: uint32 = 0;
        for (let shift: uint32 = 0; shift < 32; shift += 7) {
            const part = this.byte();
            value |= (part & 127) << shift;
            if (part < 128) {
                return value;
            }
        }
        throw new Error("Invalid number in a document");
    }

    private byte(this: mut<Bytes>): uint32 {
        if (this.at >= this.data.len()) {
            throw new Error("Incomplete document");
        }
        const part = uint32(this.data[this.at]);
        this.at += 1;
        return part;
    }

    /** True after the last part. */
    ended(): boolean {
        return this.at === this.data.len();
    }

    text(this: mut<Bytes>): string {
        const length = this.number();
        if (length > this.data.len() - this.at) {
            throw new Error("Incomplete document");
        }
        const text = fromBytes(this.data.slice(this.at, this.at + length));
        this.at += length;
        if (text === null) {
            throw new Error("Invalid text in a document");
        }
        return text;
    }
}
