import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
class Item { log: Arc<Atomic<int32>>; k: int32; constructor(log: owned<Arc<Atomic<int32>>>, k: int32) { this.log = move(log); this.k = k; } @drop close(this: mut<Item>): void { this.log.value.store(this.log.value.load() * 10 + this.k); } }
class Holder implements Clone { item: Arc<Item>; constructor(item: Arc<Item>) { this.item = item.clone(); } }
export function run(): int32 {
    const log = new Arc<Atomic<int32>>(new Atomic<int32>(0));
    {
        const seed = new Holder(new Arc<Item>(new Item(log.clone(), 3)));
        let items: Holder[] = [];
        items.resize(4, seed);
        items.resize(1, seed);
        if (log.value.load() !== 0 || items[0].item.value.k !== 3) return -1;
    }
    return log.value.load();
}