import type { int32, uint32 } from "../platform/core.js";
import { Uint32Vector } from "../platform/uint32-vector.js";

export function nextMergeWidth(width: uint32, count: uint32): uint32 {
    return width >= count - width ? count : width + width;
}

export function orderedPositions(count: uint32, compare: (first: uint32, second: uint32) => int32): Uint32Vector {
    let source = new Uint32Vector(count);
    for (let index: uint32 = 0; index < count; index += 1) source.append(index);
    if (count < 2) return source;
    let output = new Uint32Vector(count);
    let width: uint32 = 1;
    while (width < count) {
        output.clear();
        let start: uint32 = 0;
        while (start < count) {
            const middle = width >= count - start ? count : start + width;
            const end = width >= count - middle ? count : middle + width;
            let left = start;
            let right = middle;
            while (left < middle || right < end) {
                if (right === end || (left < middle && compare(source.at(left), source.at(right)) <= 0)) {
                    output.append(source.at(left));
                    left += 1;
                } else {
                    output.append(source.at(right));
                    right += 1;
                }
            }
            start = end;
        }
        const previous = source;
        source = output;
        output = previous;
        width = nextMergeWidth(width, count);
    }
    return source;
}
