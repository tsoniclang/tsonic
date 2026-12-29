import { Arc } from "common:arc";
import { AcqRel, Acquire, Atomic, Relaxed, Release, SeqCst } from "common:atomic";
import { spawn } from "common:threads";
class Counters {
    readonly ready: Atomic<uint32>;
    readonly total: Atomic<uint32>;
    constructor() {
        this.ready = new Atomic<uint32>(0);
        this.total = new Atomic<uint32>(0);
    }
}

function add(c: Arc<Counters>): void {
    c.value.ready.fetchAdd(1, Release);
    while (c.value.ready.load(Acquire) !== 3) {}
    for (let i: int32 = 0; i < 1024; i += 1) {
        c.value.total.fetchAdd(1, Relaxed);
        let seen = c.value.total.load(Acquire);
        while (true) {
            const old = c.value.total.compareExchange(seen, seen + 1, AcqRel, Acquire);
            if (old === seen) {
                break;
            }
            seen = old;
        }
        // Restore exactly the amount removed, plus this worker's third unit.
        const removed = c.value.total.exchange(0, SeqCst);
        c.value.total.fetchAdd(removed + 1, Release);
    }
}

export function main(): void {
    const counters = new Arc<Counters>(new Counters());
    const a = counters.clone();
    const b = counters.clone();
    const c = counters.clone();
    const first = spawn(() => add(a));
    const second = spawn(() => add(b));
    const third = spawn(() => add(c));
    move(first).join();
    move(second).join();
    move(third).join();
    if (counters.value.total.load(Acquire) !== 9216) {
        throw new Error("lost atomic update");
    }

    const signed = new Atomic<int8>(127);
    if (
        signed.fetchAdd(1) !== 127 ||
        signed.compareExchange(-128, 3, AcqRel, Acquire) !== -128 ||
        signed.load() !== 3
    ) {
        throw new Error("signed byte");
    }
    const small = new Atomic<uint16>(65535);
    if (small.fetchAdd(1) !== 65535 || small.exchange(1) !== 0) {
        throw new Error("unsigned word");
    }
    const large = new Atomic<uint64>(18446744073709551615);
    if (large.fetchAdd(1) !== 18446744073709551615 || large.load(Acquire) !== 0) {
        throw new Error("wide word");
    }
}
