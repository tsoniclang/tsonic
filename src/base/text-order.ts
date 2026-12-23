import type { int32, uint32 } from "../platform/core.js";
import { scalarAt } from "../platform/strings.js";

// By the numbers of the characters. The order of the units of a text differs from it above U+FFFF.
export function compareScalars(left: string, right: string): int32 {
    let offset: uint32 = 0;
    while (true) {
        const first = scalarAt(left, offset);
        const second = scalarAt(right, offset);
        if (first === null) return second === null ? 0 : -1;
        if (second === null) return 1;
        if (first !== second) return first < second ? -1 : 1;
        const width: uint32 = first < 0x10000 ? 1 : 2;
        offset += width;
    }
}
