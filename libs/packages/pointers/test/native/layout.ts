import { align, attr } from "lang:attributes";
import { Plain } from "lang:capabilities";
import { unsafe } from "lang:unsafe";
import { AllocatedList, Heap } from "@tsonic/pointers";

attr(align(16));
class Row implements Plain {
    words: uint32[4];

    constructor(n: uint32) {
        this.words = [n, n, n, n];
    }
}

function oversized(): void {
    const heap = new Heap<uint8[65536][65536]>();
    try {
        const invalid = heap.allocate(4294967295);
        unsafe(() => heap.release(invalid, 4294967295));
    } catch (error) {
        return;
    }
    throw new Error("accepted an impossible block layout");
}

function aligned(): void {
    const heap = new Heap<Row>();
    const original = heap.allocate(2);
    try {
        unsafe(() => original.write(new Row(1)));
        const copy = unsafe(() => original.read());
        unsafe(() => original.write(copy));
        oversized();
        const retained = unsafe(() => original.read());
        if (retained.words[0] !== 1 || retained.words[3] !== 1) {
            throw new Error("failed allocation changed the live block");
        }
    } finally {
        unsafe(() => heap.release(original, 2));
    }

    let list = unsafe(() => new AllocatedList<Row, Heap<Row>>(heap));
    if (list.slice().len() !== 0 || list.slice(0).len() !== 0) {
        throw new Error("aligned empty view");
    }
    list.reserve(2);
    list.push(new Row(1));
    list.reserve(3);
    list.push(new Row(2));
    {
        let second: mut<Slice<Row>> = list.slice(1);
        second[0].words[0] = 7;
    }
    const both = list.slice();
    if (both.len() !== 2 || both[0].words[0] !== 1 || both[0].words[3] !== 1) {
        throw new Error("lost live prefix");
    }
    if (both[1].words[0] !== 7 || both[1].words[1] !== 2 || both[1].words[2] !== 2 || both[1].words[3] !== 2) {
        throw new Error("wrong mutable suffix");
    }
}

export function main(): void {
    aligned();
    const heap = new Heap<uint8[0]>();
    let list = unsafe(() => new AllocatedList<uint8[0], Heap<uint8[0]>>(heap));
    list.reserve(3);
    for (let i: uint32 = 0; i < 3; i += 1) {
        list.push(new uint8[0]());
    }
    if (list.slice(1).len() !== 2) {
        throw new Error("zero-sized suffix lost its length");
    }
}
