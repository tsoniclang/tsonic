import {
    add,
    subtract,
    multiply,
    divide,
    remainder,
    negate,
    power,
    shiftLeft,
    toInt8,
    toUint128,
} from "common:checked";

// Refuse the indicated use. Integer widths and signs must agree.
export function main(): void {
    add(int16(1), uint16(1));
}
