import { unitWidth } from "./positions";
import { scalarAt } from "./units";

// The caller has checked the starting position and a one-unit needle.
export function findUnit(text: string, part: string, from: uint32): uint32 | null {
    const code = scalarAt(part, 0);
    if (code === null) return null;
    let offset: uint32 = 0;
    for (const scalar of text) {
        if (offset >= from && scalar.code === code) return offset;
        offset += unitWidth(scalar.code);
    }
    return null;
}
