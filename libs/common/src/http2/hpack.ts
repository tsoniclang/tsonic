import { byteCount, toBytes } from "../text";
import { Copy } from "lang:capabilities";
import { decodeBytes } from "../buffer";
import { staticFields, prefixTree } from "./tables";

function invalid(): never {
    throw new Error("ERR_HTTP2_SESSION_ERROR: Invalid HPACK block");
}

function integer(out: mut<uint8[]>, tag: uint8, mask: uint8, n: uint32): void {
    if (n < uint32(mask)) {
        out.push(tag | uint8(n));
        return;
    }
    out.push(tag | mask);
    let rest = n - uint32(mask);
    while (rest >= 128) {
        out.push(uint8(rest & 127) | 128);
        rest >>= 7;
    }
    out.push(uint8(rest));
}

function literal(out: mut<uint8[]>, value: string): void {
    integer(out, 0, 127, value.byteCount());
    for (const b of value.toBytes()) {
        out.push(b);
    }
}

function expand(bytes: Slice<uint8>, tree: Slice<uint32>): uint8[] {
    let out: uint8[] = [];
    let node: uint32 = 0;
    let length: uint32 = 0;
    let ones = true;
    for (const b of bytes) {
        let shift: uint32 = 8;
        while (shift > 0) {
            shift -= 1;
            const bit = (uint32(b) >> shift) & 1;
            length += 1;
            if (bit === 0) {
                ones = false;
            }
            node = tree[node + bit];
            if (node < 512) {
                continue;
            }
            if (node === 768) {
                invalid();
            }
            out.push(uint8(node - 512));
            node = 0;
            length = 0;
            ones = true;
        }
    }
    if (length > 7 || !ones) {
        invalid();
    }
    return move(out);
}

class Octets implements Copy {
    readonly text: string;
    readonly size: uint32;

    constructor(text: string, size: uint32) {
        this.text = text;
        this.size = size;
    }
}

class Cursor {
    bytes: uint8[];
    at: uint32;

    constructor(bytes: owned<uint8[]>) {
        this.bytes = move(bytes);
        this.at = 0;
    }

    peek(): uint8 {
        if (this.at >= this.bytes.len()) {
            invalid();
        }
        return this.bytes[this.at];
    }

    read(this: mut<Cursor>, mask: uint8): uint32 {
        let n = uint64(this.peek() & mask);
        this.at += 1;
        if (n < uint64(mask)) {
            return uint32(n);
        }
        let shift: uint32 = 0;
        while (true) {
            const b = this.peek();
            this.at += 1;
            n += uint64(b & 127) << shift;
            if (n > 0xffffffff) {
                invalid();
            }
            if ((b & 128) === 0) {
                return uint32(n);
            }
            if (shift >= 28) {
                invalid();
            }
            shift += 7;
        }
    }

    stringValue(this: mut<Cursor>, tree: Slice<uint32>): Octets {
        const coded = (this.peek() & 128) !== 0;
        const n = this.read(127);
        if (n > this.bytes.len() - this.at) {
            invalid();
        }
        const start = this.at;
        this.at += n;
        const raw = this.bytes.slice(start, this.at);
        if (!coded) {
            return new Octets(decodeBytes(raw, "utf8"), n);
        }
        const decoded = expand(raw, tree);
        return new Octets(decodeBytes(decoded, "utf8"), decoded.len());
    }
}

class Field implements Copy {
    readonly name: Octets;
    readonly value: Octets;
    readonly size: uint64;

    constructor(name: Octets, value: Octets) {
        this.name = name;
        this.value = value;
        this.size = uint64(name.size) + uint64(value.size) + 32;
    }
}

export class Compression {
    private readonly fixed: string[];
    private readonly tree: uint32[];
    private table: Field[];
    private used: uint64;
    private capacity: uint32;
    private allowed: uint32;
    private required: uint32 | null;
    private outbound: uint32;
    private minimum: uint32 | null;

    constructor() {
        this.fixed = staticFields();
        this.tree = prefixTree();
        this.table = [];
        this.used = 0;
        this.capacity = 4096;
        this.allowed = 4096;
        this.required = null;
        this.outbound = 4096;
        this.minimum = null;
    }

    localMaximum(this: mut<Compression>, maximum: uint32): void {
        const required = this.required;
        if (maximum < this.capacity && (required === null || maximum < required)) {
            this.required = maximum;
        }
        this.allowed = maximum;
    }

    peerMaximum(this: mut<Compression>, maximum: uint32): void {
        const next: uint32 = maximum < 4096 ? maximum : 4096;
        if (next === this.outbound) {
            return;
        }
        const minimum = this.minimum;
        if (minimum === null || next < minimum) {
            this.minimum = next;
        }
        this.outbound = next;
    }

    private lookup(index: uint32): Field {
        if (index === 0) {
            invalid();
        }
        if (index <= 61) {
            const name = this.fixed[index * 2 - 2];
            const value = this.fixed[index * 2 - 1];
            return new Field(new Octets(name, name.byteCount()), new Octets(value, value.byteCount()));
        }
        if (index - 62 >= this.table.len()) {
            invalid();
        }
        return this.table[index - 62];
    }

    private evict(this: mut<Compression>, extra: uint64): void {
        while (this.table.len() !== 0 && this.used + extra > uint64(this.capacity)) {
            const last = this.table.remove(this.table.len() - 1);
            this.used -= last.size;
        }
    }

    private insert(this: mut<Compression>, field: Field): void {
        this.evict(field.size);
        if (field.size > uint64(this.capacity)) {
            return;
        }
        this.table.insert(0, field);
        this.used += field.size;
    }

    private field(this: mut<Compression>, input: mut<Cursor>): Field {
        const tag = input.peek();
        if ((tag & 128) !== 0) {
            return this.lookup(input.read(127));
        }
        const keep = (tag & 64) !== 0;
        const index = input.read(keep ? 63 : 15);
        const name = index === 0 ? input.stringValue(this.tree) : this.lookup(index).name;
        const result = new Field(name, input.stringValue(this.tree));
        if (keep) {
            this.insert(result);
        }
        return result;
    }

    // Decode even an over-limit list so the next stream sees the right dynamic table.
    decode(this: mut<Compression>, bytes: owned<uint8[]>, limit: uint32): string[] | null {
        let input = new Cursor(move(bytes));
        let fields: string[] = [];
        let total: uint64 = 0;
        let changes: uint32 = 0;
        while (input.at < input.bytes.len()) {
            if ((input.peek() & 224) === 32) {
                if (total !== 0 || changes === 2) {
                    invalid();
                }
                const size = input.read(31);
                const required = this.required;
                if (size > this.allowed || (required !== null && size > required)) {
                    invalid();
                }
                if (changes === 1 && size < this.capacity) {
                    invalid();
                }
                this.required = null;
                this.capacity = size;
                this.evict(0);
                changes += 1;
                continue;
            }
            if (this.required !== null) {
                invalid();
            }
            const field = this.field(input);
            total += field.size;
            if (total <= uint64(limit)) {
                fields.push(field.name.text);
                fields.push(field.value.text);
            }
        }
        if (this.required !== null) {
            invalid();
        }
        if (total > uint64(limit)) {
            return null;
        }
        return move(fields);
    }

    encode(this: mut<Compression>, fields: Slice<string>): uint8[] {
        let out: uint8[] = [];
        const minimum = this.minimum;
        if (minimum !== null) {
            integer(out, 32, 31, minimum);
            if (minimum !== this.outbound) {
                integer(out, 32, 31, this.outbound);
            }
            this.minimum = null;
        }
        for (let i: uint32 = 0; i < fields.len(); i += 2) {
            const name = fields[i];
            const value = fields[i + 1];
            const sensitive =
                name === "authorization" ||
                name === "proxy-authorization" ||
                name === "cookie" ||
                name === "set-cookie";
            let index: uint32 = 0;
            let match = false;
            for (let j: uint32 = 0; j < this.fixed.len(); j += 2) {
                if (this.fixed[j] !== name) {
                    continue;
                }
                if (index === 0) {
                    index = j / 2 + 1;
                }
                if (!sensitive && this.fixed[j + 1] === value) {
                    index = j / 2 + 1;
                    match = true;
                    break;
                }
            }
            if (match) {
                integer(out, 128, 127, index);
            } else {
                integer(out, sensitive ? 16 : 0, 15, index);
                if (index === 0) {
                    literal(out, name);
                }
                literal(out, value);
            }
        }
        return move(out);
    }
}
