import { invalidRange, isUint32, type int32, type mut, type uint32 } from "../platform/core.js";
import { allocateWords, readWord, wordCapacity, type Words, writeWord } from "../platform/words.js";

type Compare = (first: uint32, second: uint32) => int32;

export function nextMergeWidth(width: uint32, count: uint32): uint32 {
    return width >= count - width ? count : width + width;
}

function pairs(output: mut<Words>, count: uint32, compare: Compare): void {
    let first: uint32 = 0;
    while (count - first > 1) {
        const second = first + 1;
        const ordered = compare(first, second) <= 0;
        writeWord(output, first, ordered ? first : second);
        writeWord(output, second, ordered ? second : first);
        first += 2;
    }
    if (first < count) writeWord(output, first, first);
}

function merge(source: Words, output: mut<Words>, width: uint32, count: uint32, compare: Compare): void {
    let start: uint32 = 0;
    while (start < count) {
        const middle = width >= count - start ? count : start + width;
        const end = width >= count - middle ? count : middle + width;
        let left = start;
        let right = middle;
        for (let position = start; position < end; position += 1) {
            if (right === end || (left < middle && compare(readWord(source, left), readWord(source, right)) <= 0)) {
                writeWord(output, position, readWord(source, left));
                left += 1;
            } else {
                writeWord(output, position, readWord(source, right));
                right += 1;
            }
        }
        start = end;
    }
}

export class OrderedPositions {
    private positions: Words;

    constructor(count: uint32, compare: Compare) {
        this.positions = allocateWords(count);
        if (count < 2) return;
        if (count === 2) {
            pairs(this.positions, count, compare);
            return;
        }

        // Select the first destination so the last run lands in positions.
        let inResult = true;
        for (let width: uint32 = 2; width < count; width = nextMergeWidth(width, count)) inResult = !inResult;
        let scratch = allocateWords(count);
        if (inResult) pairs(this.positions, count, compare);
        else pairs(scratch, count, compare);
        for (let width: uint32 = 2; width < count; width = nextMergeWidth(width, count)) {
            if (inResult) merge(this.positions, scratch, width, count, compare);
            else merge(scratch, this.positions, width, count, compare);
            inResult = !inResult;
        }
    }

    count(): uint32 { return wordCapacity(this.positions); }

    at(index: uint32): uint32 {
        if (!isUint32(index) || index >= this.count()) invalidRange("Invalid ordered position");
        return readWord(this.positions, index);
    }
}
