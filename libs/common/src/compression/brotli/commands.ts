import { Input, corrupt } from "../input";
import { Bits, power } from "./bits";

// RFC 7932 §§4–5. Insert and copy codes use independent length ranges.
export function insertBase(code: uint32): uint32 {
    const values: uint32[24] = [
        0, 1, 2, 3, 4, 5, 6, 8, 10, 14, 18, 26, 34, 50, 66, 98, 130, 194, 322, 578, 1090, 2114, 6210, 22594,
    ];
    return values[code];
}

export function insertWidth(code: uint32): uint32 {
    const widths: uint32[24] = [0, 0, 0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 7, 8, 9, 10, 12, 14, 24];
    return widths[code];
}

export function copyBase(code: uint32): uint32 {
    const values: uint32[24] = [
        2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 14, 18, 22, 30, 38, 54, 70, 102, 134, 198, 326, 582, 1094, 2118,
    ];
    return values[code];
}

export function copyWidth(code: uint32): uint32 {
    const widths: uint32[24] = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 7, 8, 9, 10, 24];
    return widths[code];
}

export function insertCode(symbol: uint32): uint32 {
    const groups: uint32[11] = [0, 0, 0, 0, 8, 8, 0, 16, 8, 16, 16];
    return groups[symbol >> 6] + ((symbol >> 3) & 7);
}

export function copyCode(symbol: uint32): uint32 {
    const groups: uint32[11] = [0, 8, 0, 8, 0, 8, 16, 0, 16, 8, 16];
    return groups[symbol >> 6] + (symbol & 7);
}

export class Distances {
    private recent: uint32[4];

    constructor() {
        this.recent = [4, 11, 15, 16];
    }

    read(code: uint32, direct: uint32, postfix: uint32, bits: mut<Bits>, input: mut<Input>): uint32 {
        if (code < 4) {
            return this.recent[code];
        }
        if (code < 16) {
            const index: uint32 = code < 10 ? 0 : 1;
            const distance = this.recent[index];
            const delta = 1 + ((code - 4) % 6) / 2;
            if ((code & 1) !== 0) {
                return distance + delta;
            }
            if (distance <= delta) {
                return corrupt("Invalid Brotli short distance");
            }
            return distance - delta;
        }
        if (code < 16 + direct) {
            return code - 15;
        }
        const packed = code - direct - 16;
        const high = packed >> postfix;
        const low = packed & (power(postfix) - 1);
        const width = 1 + (high >> 1);
        const offset = ((2 + (high & 1)) << width) - 4;
        return ((offset + bits.read(input, width)) << postfix) + low + direct + 1;
    }

    remember(this: mut<Distances>, distance: uint32): void {
        this.recent[3] = this.recent[2];
        this.recent[2] = this.recent[1];
        this.recent[1] = this.recent[0];
        this.recent[0] = distance;
    }
}
