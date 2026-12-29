import { bfloat16 } from "lang:numbers";
import { participant } from "./position";

type Whole = int8 | int16 | int32 | int64 | uint8 | uint16 | uint32 | uint64;
export type Numeric = Whole | float16 | bfloat16 | float32 | float64;
export type Combine<T extends Numeric> = (left: T, right: T) => T;
export type Shuffle<T extends Numeric> = (mask: uint64, value: T, source: uint32) => T;
export type BitIndex = (mask: uint64) => uint32;
export type Fault = (code: uint32, site: uint32) => void;

export function any(votes: uint64): boolean {
    return votes !== 0;
}
export function all(dissent: uint64): boolean {
    return dissent === 0;
}

export function firstValue<T extends Numeric>(value: T, mask: uint64, shuffle: Shuffle<T>, first: BitIndex): T {
    return shuffle(mask, value, first(mask));
}

export function select<T extends Numeric>(
    value: T,
    lane: uint32,
    width: uint32,
    source: uint32,
    mask: uint64,
    site: uint32,
    shuffle: Shuffle<T>,
    record: Fault,
): T {
    const present = participant(mask, width, source);
    const result = shuffle(mask, value, present ? source : lane);
    if (present) {
        return result;
    }
    record(4, site);
    return 0;
}

// A join always visits set bits in lane order, including a full wave.
// Every lane executes the same shuffles even for an exclusive scan.
export function ordered<T extends Numeric>(
    value: T,
    lane: uint32,
    mask: uint64,
    scan: boolean,
    combine: Combine<T>,
    shuffle: Shuffle<T>,
    first: BitIndex,
): T {
    let left = mask;
    let result: T = 0;
    while (left !== 0) {
        const source = first(left);
        const next = shuffle(mask, value, source);
        if (scan) {
            if (source < lane) {
                result = combine(result, next);
            }
        } else {
            result = left === mask ? next : combine(result, next);
        }
        left &= left - 1;
    }
    return result;
}

// The width is the physical wave size even on a partial last wave.
export function fold<T extends Numeric>(
    value: T,
    lane: uint32,
    width: uint32,
    mask: uint64,
    scan: boolean,
    combine: Combine<T>,
    shuffle: Shuffle<T>,
    first: BitIndex,
    leading: BitIndex,
): T {
    if (mask !== 18446744073709551615 && (mask & (mask + 1)) !== 0) {
        return ordered<T>(value, lane, mask, scan, combine, shuffle, first);
    }
    let result = value;
    for (let stride: uint32 = 1; stride < width; stride *= 2) {
        const source = lane >= stride ? lane - stride : lane;
        const previous = shuffle(mask, result, source);
        if (lane >= stride) {
            result = combine(previous, result);
        }
    }
    if (!scan) {
        return shuffle(mask, result, 63 - leading(mask));
    }
    const prefix = shuffle(mask, result, lane === 0 ? lane : lane - 1);
    return lane === 0 ? 0 : prefix;
}
