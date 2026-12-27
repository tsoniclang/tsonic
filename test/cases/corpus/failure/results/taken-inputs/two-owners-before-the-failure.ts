class Log { n: Atomic<int32>; constructor() { this.n = new Atomic<int32>(0); } }
class Item {
    log: Shared<Log>;
    k: int32;
    constructor(log: owned<Shared<Log>>, k: int32) { this.log = move(log); this.k = k; }
    @drop close(this: mut<Item>): void { this.log.value.n.store(this.log.value.n.load() * 10 + this.k); }
}
function fail(log: Shared<Log>): Item { log.value.n.store(9); throw new Error("stop"); }
class Group {
    a: Item; b: Item; c: Item; d: Item;
    constructor(a: owned<Item>, b: owned<Item>, c: owned<Item>, d: owned<Item>) {
        this.a = move(a); this.b = move(b); this.c = move(c); this.d = move(d);
    }
}
type Row = { a: Item, b: Item, c: Item, d: Item };
function use(a: owned<Item>, b: owned<Item>, c: owned<Item>, d: owned<Item>): void { }
function hold(f: owned<() => int32>, c: owned<Item>, d: owned<Item>): void { }
export function construct(): int32 {
    const log = new Shared<Log>(new Log());
    try { const g = new Group(new Item(copy(log), 1), new Item(copy(log), 2), fail(log), new Item(copy(log), 3)); } catch { return log.value.n.load(); }
    return 0;
}
export function list(): int32 {
    const log = new Shared<Log>(new Log());
    try { const xs: Item[] = [new Item(copy(log), 1), new Item(copy(log), 2), fail(log), new Item(copy(log), 3)]; } catch { return log.value.n.load(); }
    return 0;
}
export function map(): int32 {
    const log = new Shared<Log>(new Log());
    try { let m = new Map<int32, Item>(); m.set(1, new Item(copy(log), 1)); m.set(2, new Item(copy(log), 2)); m.set(3, fail(log)); m.set(4, new Item(copy(log), 3)); } catch { return log.value.n.load(); }
    return 0;
}
export function record(): int32 {
    const log = new Shared<Log>(new Log());
    try { const r: Row = { a: new Item(copy(log), 1), b: new Item(copy(log), 2), c: fail(log), d: new Item(copy(log), 3) }; } catch { return log.value.n.load(); }
    return 0;
}
export function call(): int32 {
    const log = new Shared<Log>(new Log());
    try { use(new Item(copy(log), 1), new Item(copy(log), 2), fail(log), new Item(copy(log), 3)); } catch { return log.value.n.load(); }
    return 0;
}
export function capture(): int32 {
    const log = new Shared<Log>(new Log());
    try { const a = new Item(copy(log), 1); const b = new Item(copy(log), 2); hold(move((): int32 => a.k + b.k), fail(log), new Item(copy(log), 3)); } catch { return log.value.n.load(); }
    return 0;
}