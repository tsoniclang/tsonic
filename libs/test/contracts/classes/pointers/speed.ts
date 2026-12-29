import { view, edit, heapAllocate, freeBlock } from "common:pointers";
import { unsafe } from "lang:unsafe";

export function sample(n: uint32): uint32 {
    let sum: uint32 = 0;
    for (let i: uint32 = 1; i <= n; i += 1) {
        const p = heapAllocate<uint32>(1);
        unsafe(() => p.write(i));
        sum += unsafe(() => p.read());
        unsafe(() => freeBlock(p, 1));
    }
    return sum;
}

export function main(): void {
    const observed = sample(32);
    if (observed !== 528) {
        throw new Error("Unexpected result");
    }
}
