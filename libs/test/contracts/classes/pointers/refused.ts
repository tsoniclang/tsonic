import { view, edit, heapAllocate, freeBlock } from "common:pointers";
import { unsafe } from "lang:unsafe";

// Refuse the indicated use. A raw free requires the original allocation and proven last use.
export function main(): void {
    const p = heapAllocate<uint32>(1);
    freeBlock(p, 1);
}
