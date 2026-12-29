import { includes } from "../text/tables";
import { rangeData, foldData, foldIndex } from "./data";

export function group(c: uint32): uint32 | null {
    let first: uint32 = 0;
    let end = foldIndex.len() / 2;
    while (first < end) {
        const i = first + (end - first) / 2;
        const key = foldIndex[2 * i];
        if (c < key) {
            end = i;
        } else if (c > key) {
            first = i + 1;
        } else {
            return foldIndex[2 * i + 1];
        }
    }
    return null;
}

export function canonical(c: uint32): uint32 {
    const index = group(c);
    return index === null ? c : foldData[index + 1];
}

export function contains(offset: uint32, c: uint32): boolean {
    return includes(rangeData, offset, c);
}
