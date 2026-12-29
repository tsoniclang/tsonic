import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
function note(log: Arc<Atomic<int32>>, id: int32): void { log.value.store(log.value.load() * 10 + id); }
class Owner {
    log: Arc<Atomic<int32>>; id: int32;
    constructor(log: Arc<Atomic<int32>>, id: int32) { this.log = log.clone(); this.id = id; if (id < 0) throw new Error("id"); }
    @drop end(this: mut<Owner>): void { note(this.log, this.id); }
}
function take(x: owned<Owner>): void { if (x.id < 0) throw new Error("take"); }
async function* rows(mode: owned<int32>): AsyncSequence<int32> {
    try {
        if (mode === 0) throw new Error("first");
        yield 3;
        if (mode === 1 || mode === 2) throw new Error("later");
        yield 4;
    } finally { if (mode === 3) throw new Error("close"); }
}
export async function run(mode: owned<int32>): Task<int32> {
    const log = new Arc<Atomic<int32>>(new Atomic<int32>(0));
    try {
        const first = new Owner(log, 1);
        let last = new Owner(log, 2);
        for await (const id of rows(mode)) {
            take(move(last));
            last = new Owner(log, id);
            if (mode === 2) continue;
            if (mode === 3) break;
            if (mode === 4) throw new Error("body");
        }
    } catch { note(log, 9); }
    return log.value.load();
}