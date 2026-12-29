import { scalarText } from "./units";

// Owns UTF-8: the bytes of a character, and reading bytes that may not be valid.

export function utf8Width(code: uint32): uint32 {
    if (code < 0x80) {
        return 1;
    }
    if (code < 0x800) {
        return 2;
    }
    if (code < 0x10000) {
        return 3;
    }
    return 4;
}

export const replacement: uint32 = 0xfffd;

export function addUtf8(out: mut<uint8[]>, c: uint32): void {
    if (c < 0x80) {
        out.push(uint8(c));
        return;
    }
    const width = utf8Width(c);
    const lead: uint32 = width === 2 ? 0xc0 : width === 3 ? 0xe0 : 0xf0;
    let shift: uint32 = (width - 1) * 6;
    out.push(uint8(lead | (c >> shift)));
    while (shift > 0) {
        shift -= 6;
        out.push(uint8(0x80 | ((c >> shift) & 0x3f)));
    }
}

// The state of a UTF-8 decoder between two pieces of input, as the Encoding Standard describes it.
export class Utf8State {
    needed: uint32;
    code: uint32;
    low: uint8;
    high: uint8;

    constructor() {
        this.needed = 0;
        this.code = 0;
        this.low = 0x80;
        this.high = 0xbf;
    }

    reset(this: mut<Utf8State>): void {
        this.needed = 0;
        this.code = 0;
        this.low = 0x80;
        this.high = 0xbf;
    }
}

// Starts a sequence with its first byte. False if no sequence begins with this byte.
function start(state: mut<Utf8State>, first: uint8): boolean {
    if (first >= 0xc2 && first <= 0xdf) {
        state.needed = 1;
        state.code = uint32(first & 0x1f);
    } else if (first >= 0xe0 && first <= 0xef) {
        if (first === 0xe0) {
            state.low = 0xa0;
        }
        if (first === 0xed) {
            state.high = 0x9f;
        }
        state.needed = 2;
        state.code = uint32(first & 0x0f);
    } else if (first >= 0xf0 && first <= 0xf4) {
        if (first === 0xf0) {
            state.low = 0x90;
        }
        if (first === 0xf4) {
            state.high = 0x8f;
        }
        state.needed = 3;
        state.code = uint32(first & 0x07);
    } else {
        return false;
    }
    return true;
}

// An invalid continuation leaves the offending byte for the next sequence.
function continuation(state: mut<Utf8State>, b: uint8): boolean {
    if (b < state.low || b > state.high) {
        return false;
    }
    state.low = 0x80;
    state.high = 0xbf;
    state.code = (state.code << 6) | uint32(b & 0x3f);
    state.needed -= 1;
    return true;
}

export function toBytes(this: string): uint8[] {
    let bytes: uint8[] = [];
    for (const c of this) {
        addUtf8(bytes, c.code);
    }
    return move(bytes);
}

// Strict UTF-8 accepts a leading BOM as an ordinary scalar.
export function fromBytes(data: Slice<uint8>): string | null {
    let state = new Utf8State();
    let result = "";
    for (const b of data) {
        if (state.needed === 0) {
            if (b < 0x80) {
                result += scalarText(uint32(b));
            } else if (!start(state, b)) {
                return null;
            }
        } else {
            if (!continuation(state, b)) {
                return null;
            }
            if (state.needed === 0) {
                result += scalarText(state.code);
            }
        }
    }
    return state.needed === 0 ? result : null;
}

// Reads the bytes into `out`, which gets UTF-8. A byte that fits nowhere gives U+FFFD, or an error with `fatal`.
export function decodeUtf8(state: mut<Utf8State>, input: Slice<uint8>, fatal: boolean, out: mut<uint8[]>): void {
    let i: uint32 = 0;
    while (i < input.len()) {
        const b = input[i];
        if (state.needed === 0) {
            if (b < 0x80) {
                out.push(b);
            } else if (!start(state, b)) {
                invalid(fatal, out);
            }
            i += 1;
            continue;
        }
        if (!continuation(state, b)) {
            state.reset();
            invalid(fatal, out);
            continue;
        }
        if (state.needed === 0) {
            addUtf8(out, state.code);
        }
        i += 1;
    }
}

// The end of the input: an unfinished sequence is invalid.
export function finishUtf8(state: mut<Utf8State>, fatal: boolean, out: mut<uint8[]>): void {
    if (state.needed === 0) {
        return;
    }
    state.reset();
    invalid(fatal, out);
}

export function invalid(fatal: boolean, out: mut<uint8[]>): void {
    if (fatal) {
        throw new Error("ERR_ENCODING_INVALID: The encoded data was not valid");
    }
    addUtf8(out, replacement);
}
