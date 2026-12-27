class Log { n: Atomic<int32>; constructor() { this.n = new Atomic<int32>(0); } }
function note(log: Shared<Log>, n: int32): void { log.value.n.store(10 * log.value.n.load() + n); }
class Part {
    log: Shared<Log>;
    constructor(log: Shared<Log>) { this.log = copy(log); }
    @drop end(this: mut<Part>): void { note(this.log, 3); }
}

function* items(log: owned<Shared<Log>>, fail: owned<boolean>): Sequence<int32> {
    const part = new Part(log);
    try {
        try {
            yield 1;
            if (fail) throw new Error("failure");
        } finally { note(log, 1); }
    } catch (e) { note(log, 2); }
}

export function run(fail: boolean, stop: boolean): int32 {
    const log = new Shared<Log>(new Log());
    for (const v of items(copy(log), fail)) { if (stop) break; }
    return log.value.n.load();
}