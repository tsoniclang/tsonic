import { unsafe } from "lang:unsafe";
import { unfilled, unfilledArray } from "@tsonic/memory";

type Pair = { first: uint16; tail: uint8[2] };

// The allocation exceeds isize::MAX on a 64-bit host. No element is constructed.
function oversized(): void {
    try {
        unsafe(() => unfilled<uint8[65536][65536]>(4294967295));
    } catch (error) {
        return;
    }
    throw new Error("accepted an impossible list layout");
}

export function main(): void {
    let empty = unsafe(() => unfilled<uint8[0]>(17));
    for (let i: uint32 = 0; i < 17; i += 1) {
        empty[i] = new uint8[0]();
    }
    if (empty.len() !== 17) {
        throw new Error("lost zero-sized elements");
    }
    let list = unsafe(() => unfilled<Pair>(2));
    list[0] = { first: 1, tail: [2, 3] };
    list[1] = { first: 4, tail: [5, 6] };
    let bytes = unsafe(() => unfilledArray<uint8, 2>());
    bytes[0] = 7;
    bytes[1] = 8;
    if (bytes[0] !== 7 || bytes[1] !== 8 || list[0].first + uint16(list[1].tail[0]) !== 6) {
        throw new Error("wrong fixed or aggregate element");
    }
    oversized();
}
