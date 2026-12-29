import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
class Log { n: Atomic<int32>; constructor() { this.n = new Atomic<int32>(0); } }
class Part {
    log: Arc<Log>;
    digit: int32;
    constructor(log: Arc<Log>, digit: int32) { this.log = log.clone(); this.digit = digit; }
    @drop end(this: mut<Part>): void { this.log.value.n.store(this.log.value.n.load() * 10 + this.digit); }
}
class SetUp {
    a: Part;
    b: Part;
    c: Part;
    ready: boolean;
    constructor(log: Arc<Log>, k: int32, fail: boolean) {
        if (k === 0) { this.a = new Part(log, 1); this.b = new Part(log, 2); }
        else if (k === 1) { this.b = new Part(log, 2); this.c = new Part(log, 3); }
        else { this.c = new Part(log, 3); this.a = new Part(log, 1); }
        if (fail) throw new Error("stopped");
        this.a = new Part(log, 4);
        this.b = new Part(log, 5);
        this.c = new Part(log, 6);
        this.ready = true;
    }
}
export function run(k: int32): int32 {
    const log = new Arc<Log>(new Log());
    try { const value = new SetUp(log, k, true); }
    catch { return log.value.n.load(); }
    return 0;
}