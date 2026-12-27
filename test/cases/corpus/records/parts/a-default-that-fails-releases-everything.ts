class Item { log: Shared<Atomic<int32>>; k: int32; constructor(log: owned<Shared<Atomic<int32>>>, k: int32) { this.log = move(log); this.k = k; } @drop close(this: mut<Item>): void { this.log.value.store(this.log.value.load() * 10 + this.k); } }
function no(): int32 { throw new Error("no"); }
function make(log: Shared<Atomic<int32>>): { a: Item, b: int32 | null, c: Item, d: Item } { return { a: new Item(copy(log), 1), b: null, c: new Item(copy(log), 3), d: new Item(copy(log), 4) }; }
function use(log: Shared<Atomic<int32>>): void { const { c, b = no(), a } = make(log); }
export function run(): int32 { const log = new Shared<Atomic<int32>>(new Atomic<int32>(0)); try { use(log); } catch (error) { return log.value.load(); } return 0; }