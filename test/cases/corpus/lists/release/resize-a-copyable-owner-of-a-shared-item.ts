class Item { log: Shared<Atomic<int32>>; k: int32; constructor(log: owned<Shared<Atomic<int32>>>, k: int32) { this.log = move(log); this.k = k; } @drop close(this: mut<Item>): void { this.log.value.store(this.log.value.load() * 10 + this.k); } }
class Holder implements Copyable { item: Shared<Item>; constructor(item: Shared<Item>) { this.item = copy(item); } }
export function run(): int32 {
    const log = new Shared<Atomic<int32>>(new Atomic<int32>(0));
    {
        const seed = new Holder(new Shared<Item>(new Item(copy(log), 3)));
        let items: Holder[] = [];
        items.resize(4, seed);
        items.resize(1, seed);
        if (log.value.load() !== 0 || items[0].item.value.k !== 3) return -1;
    }
    return log.value.load();
}