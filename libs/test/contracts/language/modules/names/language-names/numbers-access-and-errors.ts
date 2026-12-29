import { add } from "common:checked";
class Item { n: int32; constructor(n: int32) { this.n = n; } }
export function take(item: owned<Item>, count: mut<uint32>): int32 {
    count += 1;
    if (item.n < 0) throw new Error("negative");
    return add(item.n, 1);
}