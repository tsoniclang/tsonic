import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
class Item {
    log: Arc<Atomic<int32>>;
    constructor(log: Arc<Atomic<int32>>) { this.log = log.clone(); }
    @drop end(this: mut<Item>): void { this.log.value.store(this.log.value.load() + 1); }
}
function take(leave: boolean, c: owned<Item>): Item | null {
    try {
        try { return move(c); } finally { if (leave) throw new Error("leave"); }
    } catch {
        return null;
    }
}
export function run(leave: boolean): int32 {
    const log = new Arc<Atomic<int32>>(new Atomic<int32>(0));
    let first: int32 = 0;
    {
        const result = take(leave, new Item(log));
        if (leave !== (result === null)) return -1;
        first = log.value.load();
    }
    return first * 10 + log.value.load();
}