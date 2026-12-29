import { view, edit, heapAllocate, freeBlock } from "common:pointers";
import { unsafe } from "lang:unsafe";

export function main(): void {
    let p = heapAllocate<uint32>(1);
    unsafe(() => p.write(7));
    unsafe(() => edit(p, 1))[0] += 1;
    const value: uint32 = unsafe(() => view(p, 1))[0];
    unsafe(() => freeBlock(p, 1));
    if (value !== 8) {
        throw new Error("Projection");
    }
}
