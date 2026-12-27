class Item { log: Shared<Atomic<int32>>; k: int32; constructor(log: owned<Shared<Atomic<int32>>>, k: int32) { this.log = move(log); this.k = k; } @drop close(this: mut<Item>): void { this.log.value.store(this.log.value.load() * 10 + this.k); } }
export function run(): int32 {
    const log = new Shared<Atomic<int32>>(new Atomic<int32>(0));
    {
        const seed = new Shared<Item>(new Item(copy(log), 7));
        let items: Shared<Item>[] = [];
        items.resize(3, seed);
        items.resize(0, seed);
        if (log.value.load() !== 0 || items.count !== 0) return -1;
    }
    return log.value.load();
}