import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
class Marker {
    log: Arc<Atomic<int32>>;
    constructor(log: owned<Arc<Atomic<int32>>>) { this.log = move(log); }
    @drop close(this: mut<Marker>): void { this.log.value.store(this.log.value.load() * 10 + 4); }
}
function finish(value: owned<Marker>): void {}
function fail(at: int32, here: int32): void { if (at === here) throw new Error("failed"); }
function work(log: Arc<Atomic<int32>>, at: int32): void {
    const marker = new Marker(log.clone());
    try { fail(at, 1); finish(move(marker)); fail(at, 2); }
    finally { log.value.store(log.value.load() * 10 + 7); }
}
export function run(at: int32): int32 {
    const log = new Arc<Atomic<int32>>(new Atomic<int32>(0));
    try { work(log, at); } catch { return log.value.load() * 10 + 8; }
    return log.value.load();
}