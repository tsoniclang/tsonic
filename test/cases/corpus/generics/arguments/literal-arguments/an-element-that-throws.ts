class Log { n: int32; constructor() { this.n = 0; } }
class Item { log: Shared<Atomic<int32>>; constructor(log: owned<Shared<Atomic<int32>>>) { this.log = move(log); } @drop end(this: mut<Item>): void { this.log.value.store(this.log.value.load() + 1); } }
function fail(): Item { throw new Error("no"); }
function count<T>(xs: T[]): uint32 { return xs.count; }
export function run(): int32 { const log = new Shared<Atomic<int32>>(new Atomic<int32>(0)); try { count([new Item(copy(log)), fail()]); } catch (error) { return log.value.load() + 10; } return 0; }