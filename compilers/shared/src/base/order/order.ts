import type { int32, mut, uint32 } from "../../platform/core.js";
import { type Uint32Vector, zeros } from "../identity/uint32-vector.js";

type Compare = (first: uint32, second: uint32) => int32;

export function nextMergeWidth(width: uint32, count: uint32): uint32 {
    return width >= count - width ? count : width + width;
}

function pairs(output: mut<Uint32Vector>, count: uint32, compare: Compare): void {
    let first: uint32 = 0;
    while (count - first > 1) {
        const second = first + 1;
        const ordered = compare(first, second) <= 0;
        output.replace(first, ordered ? first : second);
        output.replace(second, ordered ? second : first);
        first += 2;
    }
    if (first < count) {
        output.replace(first, first);
    }
}

function merge(source: Uint32Vector, output: mut<Uint32Vector>, width: uint32, count: uint32, compare: Compare): void {
    let start: uint32 = 0;
    while (start < count) {
        const middle = width >= count - start ? count : start + width;
        const end = width >= count - middle ? count : middle + width;
        let left = start;
        let right = middle;
        for (let position = start; position < end; position += 1) {
            if (right === end || (left < middle && compare(source.at(left), source.at(right)) <= 0)) {
                output.replace(position, source.at(left));
                left += 1;
            } else {
                output.replace(position, source.at(right));
                right += 1;
            }
        }
        start = end;
    }
}

export class OrderedPositions {
    private positions: Uint32Vector;

    constructor(count: uint32, compare: Compare) {
        this.positions = zeros(count);
        if (count < 2) {
            return;
        }
        if (count === 2) {
            pairs(this.positions, count, compare);
            return;
        }

        // Select the first destination so the last run lands in positions.
        let inResult = true;
        for (let width: uint32 = 2; width < count; width = nextMergeWidth(width, count)) {
            inResult = !inResult;
        }
        let scratch = zeros(count);
        if (inResult) {
            pairs(this.positions, count, compare);
        } else {
            pairs(scratch, count, compare);
        }
        for (let width: uint32 = 2; width < count; width = nextMergeWidth(width, count)) {
            if (inResult) {
                merge(this.positions, scratch, width, count, compare);
            } else {
                merge(scratch, this.positions, width, count, compare);
            }
            inResult = !inResult;
        }
    }

    count(): uint32 {
        return this.positions.count();
    }

    at(index: uint32): uint32 {
        return this.positions.at(index);
    }
}
