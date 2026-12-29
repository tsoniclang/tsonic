import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
class Log { n: Atomic<int32>; constructor() { this.n = new Atomic<int32>(0); } }
function note(log: Arc<Log>, n: int32): void { log.value.n.store(10 * log.value.n.load() + n); }
class Part {
    log: Arc<Log>;
    constructor(log: Arc<Log>) { this.log = log.clone(); }
    @drop end(this: mut<Part>): void { note(this.log, 3); }
}

function* items(part: owned<Part>): Sequence<int32> {
    try { throw new Error("enter handler"); }
    catch (e) {
        const held = move(part);
        try {
            yield 1;
            note(held.log, 4);
        } finally { note(held.log, 1); }
        yield 2;
        note(held.log, 5);
    }
}

function consume(log: Arc<Log>, stop: int32): void {
    const sequence = items(new Part(log));
    if (stop === 0) return;
    for (const v of move(sequence)) { if (v === stop) break; }
}

export function run(stop: int32): int32 {
    const log = new Arc<Log>(new Log());
    consume(log, stop);
    return log.value.n.load();
}