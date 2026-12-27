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
function consume(item: owned<Item>): int32 { return item.id; }
export function run(flag: boolean): int32 {
    const log = new Shared<Log>(new Log());
    let token = new Item(log, 3);
    const n = flag ? consume(move(token)) : 2 * consume(move(token));
    token = new Item(log, 4);
    consume(move(token));
    return n * 100 + log.value.n.load();
}