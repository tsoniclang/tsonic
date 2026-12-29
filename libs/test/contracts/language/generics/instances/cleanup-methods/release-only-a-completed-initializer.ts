import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
class Box {
    total: Arc<Atomic<int32>>;
    constructor(total: Arc<Atomic<int32>>) { this.total = total.clone(); }
    @drop end(this: mut<Box>): void { this.total.value.store(this.total.value.load() + 1); }
}
function stop(): never { throw new Error("x"); }
export function run(fail: boolean): int32 {
    const total = new Arc<Atomic<int32>>(new Atomic<int32>(0));
    try {
        const box: Box = fail ? stop() : new Box(total);
    } catch (e) { if (e.message !== "x") return -1; }
    return total.value.load();
}