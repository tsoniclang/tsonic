import { findMatches, Match } from "../matches";
import { power, high } from "./bits";
import { Table, literalTable, matchTable, offsetTable } from "./fse";
import { literalBase, literalWidth, matchBase, matchWidth } from "./block";

export function append(target: mut<uint8[]>, value: uint32, count: uint32): void {
    for (let i: uint32 = 0; i < count; i += 1) {
        target.push(uint8((value >> (8 * i)) & 255));
    }
}

export function repeated(bytes: Slice<uint8>): boolean {
    if (bytes.len() < 2) {
        return false;
    }
    for (let i: uint32 = 1; i < bytes.len(); i += 1) {
        if (bytes[i] !== bytes[0]) {
            return false;
        }
    }
    return true;
}

class Stream {
    private data: uint8[];
    private pending: uint32;
    private count: uint32;

    constructor() {
        this.data = [];
        this.pending = 0;
        this.count = 0;
    }

    put(this: mut<Stream>, value: uint32, width: uint32): void {
        this.pending |= value << this.count;
        this.count += width;
        while (this.count >= 8) {
            this.data.push(uint8(this.pending & 255));
            this.pending >>= 8;
            this.count -= 8;
        }
    }

    finish(this: mut<Stream>, target: mut<uint8[]>): void {
        this.put(1, 1);
        if (this.count !== 0) {
            this.data.push(uint8(this.pending));
        }
        for (const byte of this.data) {
            target.push(byte);
        }
    }
}

function prior(table: Table, symbol: uint32, next: uint32, emit: boolean, bits: mut<Stream>): uint32 {
    for (let i: uint32 = 0; i < table.rows.len(); i += 1) {
        const cell = table.rows[i];
        if (cell.symbol !== symbol || next < cell.base || next - cell.base >= power(cell.width)) {
            continue;
        }
        if (emit) {
            bits.put(next - cell.base, cell.width);
        }
        return i;
    }
    throw new Error("No encoding for Zstandard sequence");
}

function literalCode(n: uint32): uint32 {
    if (n < 16) {
        return n;
    }
    if (n >= 64) {
        return high(n) + 19;
    }
    let code: uint32 = 24;
    while (literalBase(code) > n) {
        code -= 1;
    }
    return code;
}

function matchCode(n: uint32): uint32 {
    if (n < 35) {
        return n - 3;
    }
    if (n >= 131) {
        return high(n - 3) + 36;
    }
    let code: uint32 = 42;
    while (matchBase(code) > n) {
        code -= 1;
    }
    return code;
}

function body(output: mut<uint8[]>, raw: Slice<uint8>, matches: Slice<Match>): void {
    let bytes: uint8[] = [];
    let cursor: uint32 = 0;
    for (const match of matches) {
        while (cursor < match.at) {
            bytes.push(raw[cursor]);
            cursor += 1;
        }
        cursor += match.length;
    }
    for (const byte of raw.slice(cursor)) {
        bytes.push(byte);
    }
    const count = bytes.len();
    const run = repeated(bytes);
    const kind: uint32 = run ? 1 : 0;
    if (count < 32) {
        append(output, (count << 3) | kind, 1);
    } else if (count < 4096) {
        append(output, (count << 4) | 4 | kind, 2);
    } else {
        append(output, (count << 4) | 12 | kind, 3);
    }
    if (run) {
        output.push(bytes[0]);
    } else {
        for (const byte of bytes) {
            output.push(byte);
        }
    }
    if (matches.len() < 128) {
        output.push(uint8(matches.len()));
    } else if (matches.len() < 0x7f00) {
        output.push(uint8(128 + (matches.len() >> 8)));
        output.push(uint8(matches.len() & 255));
    } else {
        output.push(255);
        append(output, matches.len() - 0x7f00, 2);
    }
    output.push(0);
}

function sequences(output: mut<uint8[]>, matches: Slice<Match>): void {
    const lengths = literalTable();
    const offsets = offsetTable();
    const copies = matchTable();
    let ll: uint32 = 0;
    let of: uint32 = 0;
    let ml: uint32 = 0;
    let bits = new Stream();
    let i = matches.len();
    while (i !== 0) {
        const emit = i !== matches.len();
        i -= 1;
        const match = matches[i];
        const start: uint32 = i === 0 ? 0 : matches[i - 1].at + matches[i - 1].length;
        const run = match.at - start;
        const value = match.distance + 3;
        const distance = high(value);
        const length = literalCode(run);
        const copyCode = matchCode(match.length);
        of = prior(offsets, distance, of, emit, bits);
        ml = prior(copies, copyCode, ml, emit, bits);
        ll = prior(lengths, length, ll, emit, bits);
        bits.put(run - literalBase(length), literalWidth(length));
        bits.put(match.length - matchBase(copyCode), matchWidth(copyCode));
        bits.put(value - power(distance), distance);
    }
    bits.put(ml, copies.log);
    bits.put(of, offsets.log);
    bits.put(ll, lengths.log);
    bits.finish(output);
}

export function compressed(raw: Slice<uint8>, level: int32): uint8[] {
    const stride: uint32 = level < 0 ? 1 + uint32(-level) : 1;
    const depth: uint32 = level <= 1 ? 1 : 1 + uint32(level * level) / 2;
    const matches = findMatches(raw, depth, stride);
    let output: uint8[] = [];
    if (matches.len() !== 0) {
        body(output, raw, matches);
        sequences(output, matches);
    }
    return move(output);
}
