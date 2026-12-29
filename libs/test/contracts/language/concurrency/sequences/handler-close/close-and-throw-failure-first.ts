import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
class Log { n: Atomic<int32>; constructor() { this.n = new Atomic<int32>(0); } }
function note(log: Arc<Log>, n: int32): void { log.value.n.store(10 * log.value.n.load() + n); }
class Part {
    log: Arc<Log>;
    constructor(log: Arc<Log>) { this.log = log.clone(); }
    @drop end(this: mut<Part>): void { note(this.log, 3); }
}

function* items(log: owned<Arc<Log>>, fail: owned<boolean>): Sequence<int32> {
    const part = new Part(log);
    try {
        try {
            if (fail) throw new Error("failure");
            yield 1;
        } finally { note(log, 1); }
    } catch (e) { note(log, 2); }
}

export function run(fail: boolean, stop: boolean): int32 {
    const log = new Arc<Log>(new Log());
    for (const v of items(log.clone(), fail)) { if (stop) break; }
    return log.value.n.load();
}