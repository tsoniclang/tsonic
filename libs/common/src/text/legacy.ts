import { replace } from "../ownership";
import { fromBytes } from "../text";
import { index } from "./indexes";
import { addUtf8 } from "./utf8";

const missing: uint32 = 0x110000;

function primary(name: string): string {
    if (name === "gbk") {
        return "gb18030";
    }
    if (name === "iso-8859-8-i") {
        return "iso-8859-8";
    }
    if (name === "euc-jp" || name === "iso-2022-jp" || name === "shift_jis") {
        return "jis0208";
    }
    return name;
}

function secondary(name: string): uint32[] {
    if (name === "euc-jp") {
        return index("jis0212");
    }
    if (name === "gb18030" || name === "gbk") {
        return index("gb18030-ranges");
    }
    return [];
}

function lookup(table: Slice<uint32>, pointer: uint32): uint32 {
    return pointer < table.len() ? table[pointer] : missing;
}

function extended(ranges: Slice<uint32>, pointer: uint32): uint32 {
    if ((pointer > 39419 && pointer < 189000) || pointer > 1237575) {
        return missing;
    }
    if (pointer === 7457) {
        return 0xe7c7;
    }
    let first: uint32 = 0;
    let end = ranges.len() / 2;
    while (first + 1 < end) {
        const middle = first + (end - first) / 2;
        if (ranges[2 * middle] > pointer) {
            end = middle;
        } else {
            first = middle;
        }
    }
    return ranges[2 * first + 1] + (pointer - ranges[2 * first]);
}

function shift(mode: uint32, code: uint32): uint32 {
    if (mode === 0x28) {
        if (code === 0x42) {
            return 0;
        }
        if (code === 0x4a) {
            return 1;
        }
        if (code === 0x49) {
            return 2;
        }
    }
    if (mode === 0x24 && (code === 0x40 || code === 0x42)) {
        return 3;
    }
    return missing;
}

export class LegacyDecoder {
    private readonly name: string;
    private readonly fatal: boolean;
    private readonly table: uint32[];
    private readonly extra: uint32[];
    private pending: uint8[];
    private mode: uint32;
    private shifted: boolean;

    constructor(name: string, fatal: boolean) {
        this.name = name;
        this.fatal = fatal;
        this.table = index(primary(name));
        this.extra = secondary(name);
        this.pending = [];
        this.mode = 0;
        this.shifted = false;
    }

    private invalid(out: mut<uint8[]>, count: uint32): uint32 {
        if (this.fatal) {
            throw new Error("ERR_ENCODING_INVALID_ENCODED_DATA: The encoded data was not valid");
        }
        addUtf8(out, 0xfffd);
        return count;
    }

    private emit(out: mut<uint8[]>, code: uint32, count: uint32): uint32 {
        if (code === missing) {
            return this.invalid(out, count);
        }
        addUtf8(out, code);
        return count;
    }

    private pair(out: mut<uint8[]>, code: uint32, last: uint32, count: uint32): uint32 {
        if (code === missing && last < 128) {
            return this.invalid(out, count - 1);
        }
        return this.emit(out, code, count);
    }

    private chinese(input: Slice<uint8>, out: mut<uint8[]>, a: uint32, b: uint32): uint32 {
        if (b >= 0x30 && b <= 0x39) {
            if (input.len() < 3) {
                return 0;
            }
            const c = uint32(input[2]);
            if (c < 0x81 || c > 0xfe) {
                return this.invalid(out, 1);
            }
            if (input.len() < 4) {
                return 0;
            }
            const d = uint32(input[3]);
            if (d < 0x30 || d > 0x39) {
                return this.invalid(out, 1);
            }
            const pointer = (((a - 0x81) * 10 + b - 0x30) * 126 + c - 0x81) * 10 + d - 0x30;
            return this.emit(out, extended(this.extra, pointer), 4);
        }
        if (b < 0x40 || b === 0x7f || b > 0xfe) {
            return this.pair(out, missing, b, 2);
        }
        const offset: uint32 = b < 0x7f ? 0x40 : 0x41;
        return this.pair(out, lookup(this.table, (a - 0x81) * 190 + b - offset), b, 2);
    }

    private big5(out: mut<uint8[]>, a: uint32, b: uint32): uint32 {
        if (b < 0x40 || (b > 0x7e && b < 0xa1) || b > 0xfe) {
            return this.pair(out, missing, b, 2);
        }
        const offset: uint32 = b < 0x7f ? 0x40 : 0x62;
        const pointer = (a - 0x81) * 157 + b - offset;
        if (pointer === 1133 || pointer === 1135 || pointer === 1164 || pointer === 1166) {
            addUtf8(out, pointer < 1164 ? 0xca : 0xea);
            return this.emit(out, pointer === 1133 || pointer === 1164 ? 0x304 : 0x30c, 2);
        }
        return this.pair(out, lookup(this.table, pointer), b, 2);
    }

    private sjis(out: mut<uint8[]>, a: uint32, b: uint32): uint32 {
        if (b < 0x40 || b === 0x7f || b > 0xfc) {
            return this.pair(out, missing, b, 2);
        }
        const lead: uint32 = a < 0xa0 ? 0x81 : 0xc1;
        const trail: uint32 = b < 0x7f ? 0x40 : 0x41;
        const pointer = (a - lead) * 188 + b - trail;
        if (pointer >= 8836 && pointer <= 10715) {
            return this.emit(out, 0xe000 + pointer - 8836, 2);
        }
        return this.pair(out, lookup(this.table, pointer), b, 2);
    }

    private euc(input: Slice<uint8>, out: mut<uint8[]>, a: uint32, b: uint32): uint32 {
        if (a === 0x8e && b >= 0xa1 && b <= 0xdf) {
            return this.emit(out, 0xff61 + b - 0xa1, 2);
        }
        if (a === 0x8e || b < 0xa1 || b > 0xfe) {
            return this.pair(out, missing, b, 2);
        }
        if (a !== 0x8f) {
            return this.pair(out, lookup(this.table, (a - 0xa1) * 94 + b - 0xa1), b, 2);
        }
        if (input.len() < 3) {
            return 0;
        }
        const c = uint32(input[2]);
        if (c < 0xa1 || c > 0xfe) {
            return this.pair(out, missing, c, 3);
        }
        return this.pair(out, lookup(this.extra, (b - 0xa1) * 94 + c - 0xa1), c, 3);
    }

    private iso(this: mut<LegacyDecoder>, input: Slice<uint8>, out: mut<uint8[]>, stream: boolean): uint32 {
        const a = uint32(input[0]);
        if (a === 0x1b) {
            if (input.len() < 2 && stream) {
                return 0;
            }
            if (input.len() >= 2 && (input[1] === 0x24 || input[1] === 0x28)) {
                if (input.len() < 3 && stream) {
                    return 0;
                }
                if (input.len() >= 3) {
                    const next = shift(uint32(input[1]), uint32(input[2]));
                    if (next !== missing) {
                        const consecutive = this.shifted;
                        this.mode = next;
                        this.shifted = true;
                        if (consecutive) {
                            return this.invalid(out, 3);
                        }
                        return 3;
                    }
                }
            }
            this.shifted = false;
            return this.invalid(out, 1);
        }
        this.shifted = false;
        if (this.mode < 2) {
            if (a > 0x7f || a === 0x0e || a === 0x0f) {
                return this.invalid(out, 1);
            }
            if (this.mode === 1 && a === 0x5c) {
                return this.emit(out, 0xa5, 1);
            }
            if (this.mode === 1 && a === 0x7e) {
                return this.emit(out, 0x203e, 1);
            }
            return this.emit(out, a, 1);
        }
        if (a < 0x21 || a > 0x7e) {
            return this.invalid(out, 1);
        }
        if (this.mode === 2) {
            if (a > 0x5f) {
                return this.invalid(out, 1);
            }
            return this.emit(out, 0xff61 + a - 0x21, 1);
        }
        if (input.len() < 2) {
            return 0;
        }
        const b = uint32(input[1]);
        if (b === 0x1b) {
            return this.invalid(out, 1);
        }
        if (b < 0x21 || b > 0x7e) {
            return this.invalid(out, 2);
        }
        return this.emit(out, lookup(this.table, (a - 0x21) * 94 + b - 0x21), 2);
    }

    // Zero leaves the entire incomplete prefix for the next input.
    private step(this: mut<LegacyDecoder>, input: Slice<uint8>, out: mut<uint8[]>, stream: boolean): uint32 {
        if (this.name === "iso-2022-jp") {
            return this.iso(input, out, stream);
        }
        const a = uint32(input[0]);
        if (a < 0x80) {
            return this.emit(out, a, 1);
        }
        if (this.table.len() === 128) {
            return this.emit(out, this.table[a - 128], 1);
        }
        if (this.name === "shift_jis") {
            if (a === 0x80) {
                return this.emit(out, a, 1);
            }
            if (a >= 0xa1 && a <= 0xdf) {
                return this.emit(out, 0xff61 + a - 0xa1, 1);
            }
            if (a === 0xa0 || a > 0xfc) {
                return this.invalid(out, 1);
            }
        } else if (this.name === "euc-jp") {
            if (a !== 0x8e && a !== 0x8f && (a < 0xa1 || a > 0xfe)) {
                return this.invalid(out, 1);
            }
        } else {
            if (a === 0x80 && (this.name === "gb18030" || this.name === "gbk")) {
                return this.emit(out, 0x20ac, 1);
            }
            if (a < 0x81 || a > 0xfe) {
                return this.invalid(out, 1);
            }
        }
        if (input.len() < 2) {
            return 0;
        }
        const b = uint32(input[1]);
        if (this.name === "shift_jis") {
            return this.sjis(out, a, b);
        }
        if (this.name === "euc-jp") {
            return this.euc(input, out, a, b);
        }
        if (this.name === "big5") {
            return this.big5(out, a, b);
        }
        if (this.name === "euc-kr") {
            if (b < 0x41 || b > 0xfe) {
                return this.pair(out, missing, b, 2);
            }
            return this.pair(out, lookup(this.table, (a - 0x81) * 190 + b - 0x41), b, 2);
        }
        return this.chinese(input, out, a, b);
    }

    private read(this: mut<LegacyDecoder>, input: Slice<uint8>, stream: boolean): string {
        let out: uint8[] = [];
        let at: uint32 = 0;
        while (at < input.len()) {
            const count = this.step(input.slice(at), out, stream);
            if (count === 0) {
                if (stream) {
                    this.pending = [...input.slice(at)];
                } else {
                    this.invalid(out, input.len() - at);
                }
                break;
            }
            at += count;
        }
        const text = fromBytes(out);
        if (text === null) {
            throw new Error("ERR_ENCODING_INVALID_ENCODED_DATA: Invalid decoder output");
        }
        return text;
    }

    decode(this: mut<LegacyDecoder>, input: Slice<uint8>, stream: boolean): string {
        let keep = false;
        try {
            let text = "";
            if (this.pending.len() === 0) {
                text = this.read(input, stream);
            } else {
                let bytes = replace(this.pending, []);
                for (const byte of input) {
                    bytes.push(byte);
                }
                text = this.read(bytes, stream);
            }
            keep = stream;
            return text;
        } finally {
            if (!keep) {
                this.pending.clear();
                this.mode = 0;
                this.shifted = false;
            }
        }
    }
}
