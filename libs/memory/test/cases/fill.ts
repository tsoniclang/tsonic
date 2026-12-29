import { Plain } from "lang:capabilities";
import { unsafe } from "lang:unsafe";
import { unfilled, unfilledArray } from "@tsonic/memory";

class Point implements Plain {
    x: int32;
    constructor(x: int32) {
        this.x = x;
    }
}

function partial(): void {
    let page = unsafe(() => unfilled<Point>(17));
    page[0] = new Point(42);
    throw new Error("stop");
}

export function main(): void {
    const empty = unsafe(() => unfilled<uint8>(0));
    const none = unsafe(() => unfilledArray<uint8, 0>());
    const zero: borrow<Slice<uint8>> = none;
    if (empty.len() !== 0 || zero.len() !== 0) throw new Error("empty");
    let page = unsafe(() => unfilled<uint8>(257));
    for (let i: uint32 = 0; i < page.len(); i += 1) page[i] = uint8(i % 256);
    if (page[255] !== 255 || page[256] !== 0) throw new Error("bytes");
    let pair = unsafe(() => unfilledArray<Point, 2>());
    pair[0] = new Point(20);
    pair[1] = new Point(22);
    if (pair[0].x + pair[1].x !== 42) throw new Error("points");
    let halves = unsafe(() => unfilledArray<float16, 2>());
    halves[0] = 1;
    halves[1] = 2;
    if (halves[0] + halves[1] !== 3) throw new Error("halves");
    try {
        partial();
    } catch (error) {
        if (error.message !== "stop") throw move(error);
        return;
    }
    throw new Error("partial");
}
