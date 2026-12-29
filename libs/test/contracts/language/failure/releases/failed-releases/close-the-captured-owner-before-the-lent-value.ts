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
    @drop close(this: mut<Item>): void { this.log.value.fetchAdd(this.id); }
}
function read(item: Item): int32 {
    const log = item.log.clone();
    {
        const held = new Item(log, 1);
        const observe = () => item.id;
        const readHeld = move(() => held.id);
        if (readHeld() + observe() !== 3) return 0;
    }
    return log.value.n.load();
}
export function run(): int32 {
    const log = new Arc<Log>(new Log());
    let between: int32 = 0;
    { const lent = new Item(log, 2); between = read(lent); }
    return 100 * between + log.value.n.load();
}