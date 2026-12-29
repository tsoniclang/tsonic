import type { int32, uint32 } from "../../platform/core.js";
import { scalarAt } from "../../platform/strings.js";
import { unitWidth } from "../../platform/text.js";

// How many units `right` and `left` from this place on have in common, in whole characters.
export function commonUnits(left: string, start: uint32, right: string): uint32 {
    let count: uint32 = 0;
    while (true) {
        const first = scalarAt(left, start + count);
        const second = scalarAt(right, count);
        if (first === null || second === null || first !== second) {
            return count;
        }
        count += unitWidth(first);
    }
}

// The order of two texts that are equal up to this place, by the numbers of the characters. The order of the units of
// UTF-16 differs from it above U+FFFF.
export function orderAt(left: string, right: string, place: uint32): int32 {
    const first = scalarAt(left, place);
    const second = scalarAt(right, place);
    if (first === null) {
        return second === null ? 0 : -1;
    }
    if (second === null) {
        return 1;
    }
    return first === second ? 0 : first < second ? -1 : 1;
}

export function compareScalars(left: string, right: string): int32 {
    return orderAt(left, right, commonUnits(left, 0, right));
}
