import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
import { Map } from "common:collections";
class Log { n: Atomic<int32>; constructor() { this.n = new Atomic<int32>(0); } }
class Item { log: Arc<Log>; k: int32; constructor(log: owned<Arc<Log>>, k: int32) { this.log = move(log); this.k = k; } @drop close(this: mut<Item>): void { this.log.value.n.store(this.log.value.n.load() * 10 + this.k); } }
export function run(): int32 {
    const log = new Arc<Log>(new Log());
    let m = new Map<int32, Item | int32>();
    const empty = m.replace(1, new Item(log.clone(), 1));
    if (empty !== null) return -1;
    {
        const old = m.replace(1, 7);
        if (!is<Item>(old) || old.k !== 1 || log.value.n.load() !== 0) return -2;
    }
    const number = m.replace(1, new Item(log.clone(), 2));
    if (!is<int32>(number) || number !== 7) return -3;
    {
        const removed = m.remove(1);
        if (!is<Item>(removed) || removed.k !== 2 || log.value.n.load() !== 1) return -4;
    }
    if (m.remove(1) !== null) return -5;
    return log.value.n.load();
}