// Owns UTF-8: the bytes of a character, and reading bytes that may not be valid.

export function utf8Width(code: uint32): uint32 {
    if (code < 0x80) return 1;
    if (code < 0x800) return 2;
    if (code < 0x10000) return 3;
    return 4;
}

export const replacement: uint32 = 0xFFFD;

export function addUtf8(out: mut<uint8[]>, c: uint32): void {
    if (c < 0x80) {
        out.add(uint8(c));
        return;
    }
    const width = utf8Width(c);
    const lead: uint32 = width === 2 ? 0xC0 : width === 3 ? 0xE0 : 0xF0;
    let shift: uint32 = (width - 1) * 6;
    out.add(uint8(lead | (c >> shift)));
    while (shift > 0) {
        shift -= 6;
        out.add(uint8(0x80 | ((c >> shift) & 0x3F)));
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
        this.high = 0xBF;
    }

    reset(this: mut<Utf8State>): void {
        this.needed = 0;
        this.code = 0;
        this.low = 0x80;
        this.high = 0xBF;
    }
}

// Starts a sequence with its first byte. False if no sequence begins with this byte.
function start(state: mut<Utf8State>, first: uint8): boolean {
    if (first >= 0xC2 && first <= 0xDF) {
        state.needed = 1;
        state.code = uint32(first & 0x1F);
    } else if (first >= 0xE0 && first <= 0xEF) {
        if (first === 0xE0) state.low = 0xA0;
        if (first === 0xED) state.high = 0x9F;
        state.needed = 2;
        state.code = uint32(first & 0x0F);
    } else if (first >= 0xF0 && first <= 0xF4) {
        if (first === 0xF0) state.low = 0x90;
        if (first === 0xF4) state.high = 0x8F;
        state.needed = 3;
        state.code = uint32(first & 0x07);
    } else {
        return false;
    }
    return true;
}

// Reads the bytes into `out`, which gets UTF-8. A byte that fits nowhere gives U+FFFD, or an error with `fatal`.
export function decodeUtf8(state: mut<Utf8State>, input: Slice<uint8>, fatal: boolean, out: mut<uint8[]>): void {
    let i: uint32 = 0;
    while (i < input.count) {
        const b = input[i];
        if (state.needed === 0) {
            if (b < 0x80) out.add(b);
            else if (!start(state, b)) invalid(fatal, out);
            i += 1;
            continue;
        }
        if (b < state.low || b > state.high) {
            state.reset();
            invalid(fatal, out);
            continue;
        }
        state.low = 0x80;
        state.high = 0xBF;
        state.code = (state.code << 6) | uint32(b & 0x3F);
        state.needed -= 1;
        if (state.needed === 0) addUtf8(out, state.code);
        i += 1;
    }
}

// The end of the input: an unfinished sequence is invalid.
export function finishUtf8(state: mut<Utf8State>, fatal: boolean, out: mut<uint8[]>): void {
    if (state.needed === 0) return;
    state.reset();
    invalid(fatal, out);
}

export function invalid(fatal: boolean, out: mut<uint8[]>): void {
    if (fatal) throw new Error("ERR_ENCODING_INVALID: The encoded data was not valid");
    addUtf8(out, replacement);
}
