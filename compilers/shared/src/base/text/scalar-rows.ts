import { Error, type uint32 } from "../../platform/core.js";
import { scalarAt, unitLength } from "../../platform/strings.js";

// A table of characters is a text. Its rows have one width and begin with the character. The numbers have the base 36.

// The number with `count` digits of the base 36 at this place of a table.
export function numberAt(rows: string, start: uint32, count: uint32): uint32 {
    let value: uint32 = 0;
    for (let position = start; position < start + count; position += 1) {
        const digit = scalarAt(rows, position);
        if (digit === null) {
            throw new Error("A table of characters ends too early");
        }
        value = value * 36 + (digit < 0x3a ? digit - 0x30 : digit - 0x57);
    }
    return value;
}

// Where the last row begins whose first letter is not behind this one, or null.
export function rowOf(rows: string, width: uint32, scalar: uint32): uint32 | null {
    let low: uint32 = 0;
    let high = unitLength(rows) / width;
    while (low < high) {
        const middle = (low + high) / 2;
        if (numberAt(rows, middle * width, 4) <= scalar) {
            low = middle + 1;
        } else {
            high = middle;
        }
    }
    return low === 0 ? null : (low - 1) * width;
}

// Whether a table of ranges has the character. A row is the first one and how many follow with it.
export function has(rows: string, scalar: uint32): boolean {
    const row = rowOf(rows, 6, scalar);
    return row !== null && scalar - numberAt(rows, row, 4) < numberAt(rows, row + 4, 2);
}
