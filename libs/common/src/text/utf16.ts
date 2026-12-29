// Owns UTF-16: the units of a character, and reading units from bytes.
import { addUtf8, invalid } from "./utf8";

export class Utf16State {
    half: int32;
    lead: int32;

    constructor() {
        this.half = -1;
        this.lead = -1;
    }

    reset(this: mut<Utf16State>): void {
        this.half = -1;
        this.lead = -1;
    }
}

export function leadSurrogate(c: uint32): uint32 {
    return 0xD800 + ((c - 0x10000) >> 10);
}

export function trailSurrogate(c: uint32): uint32 {
    return 0xDC00 + ((c - 0x10000) & 0x3FF);
}

export function pairedCharacter(lead: uint32, trail: uint32): uint32 {
    return 0x10000 + ((lead - 0xD800) << 10) + (trail - 0xDC00);
}

function addUnit(state: mut<Utf16State>, unit: uint32, fatal: boolean, out: mut<uint8[]>): void {
    if (state.lead >= 0) {
        const lead = uint32(state.lead);
        state.lead = -1;
        if (unit >= 0xDC00 && unit <= 0xDFFF) {
            addUtf8(out, pairedCharacter(lead, unit));
            return;
        }
        invalid(fatal, out);
    }
    if (unit >= 0xD800 && unit <= 0xDBFF) {state.lead = int32(unit);}
    else if (unit >= 0xDC00 && unit <= 0xDFFF) {invalid(fatal, out);}
    else {addUtf8(out, unit);}
}

export function decodeUtf16(state: mut<Utf16State>, input: Slice<uint8>, bigEndian: boolean, fatal: boolean, out: mut<uint8[]>): void {
    for (const b of input) {
        if (state.half < 0) {
            state.half = int32(b);
            continue;
        }
        const first = uint32(state.half);
        state.half = -1;
        const unit = bigEndian ? (first << 8) | uint32(b) : (uint32(b) << 8) | first;
        addUnit(state, unit, fatal, out);
    }
}

export function finishUtf16(state: mut<Utf16State>, fatal: boolean, out: mut<uint8[]>): void {
    const unfinished = state.half >= 0 || state.lead >= 0;
    state.reset();
    if (unfinished) {invalid(fatal, out);}
}

export function width16(code: uint32): uint32 { return code < 0x10000 ? 1 : 2; }
