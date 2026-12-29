import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
class Log {
    n: Atomic<int32>;
    constructor() { this.n = new Atomic<int32>(0); }
    add(n: int32): void { this.n.store(this.n.load() * 10 + n); }
}
class Item {
    log: Arc<Log>;
    id: int32;
    constructor(log: Arc<Log>, id: int32) { this.log = log.clone(); this.id = id; }
    @drop end(this: mut<Item>): void { this.log.value.fetchAdd(this.id); }
}
export function run(): int32 {
    const log = new Arc<Log>(new Log());
    {
        let value = new Item(log, 1);
        value = move(value);
        if (log.value.n.load() !== 0) return -1;
        value = new Item(log, 2);
        if (log.value.n.load() !== 1) return -2;
    }
    return log.value.n.load();
}