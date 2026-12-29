import { unsafe } from "lang:unsafe";
import { AllocatedList, Heap } from "@tsonic/pointers";

export function main(): void {
    const heap = new Heap<uint8>();
    let list = unsafe(() => new AllocatedList<uint8, Heap<uint8>>(heap));
    list.push(2);
    const view = list.slice();
    list.reserve(7);
    if (view[0] !== 2) throw new Error("view");
}
