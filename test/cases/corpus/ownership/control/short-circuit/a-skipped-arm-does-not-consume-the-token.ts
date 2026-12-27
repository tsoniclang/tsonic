class Log {
    n: Atomic<int32>;
    constructor() { this.n = new Atomic<int32>(0); }
    add(n: int32): void { this.n.store(this.n.load() * 10 + n); }
}
class Item {
    log: Shared<Log>;
    id: int32;
    constructor(log: Shared<Log>, id: int32) { this.log = copy(log); this.id = id; }
    @drop end(this: mut<Item>): void { this.log.value.add(this.id); }
}
function consume(item: owned<Item>): boolean { return true; }
export function run(): int32 {
    const log = new Shared<Log>(new Log());
    const a = new Item(log, 1);
    const b = new Item(log, 2);
    const c = new Item(log, 3);
    false && consume(move(a));
    true || consume(move(b));
    false ? consume(move(c)) : false;
    consume(move(c));
    consume(move(b));
    consume(move(a));
    return log.value.n.load();
}