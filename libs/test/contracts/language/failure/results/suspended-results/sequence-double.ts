import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
async function none(): Task<void> {}
async function start(): Task<void> {
    try { await none(); } finally { throw new Error("close"); }
}
class Log { n: Atomic<int32>; constructor() { this.n = new Atomic<int32>(0); } }
function mark(log: Arc<Log>, d: int32): void {
    log.value.n.store(log.value.n.load() * 10 + d);
}
class K {
    log: Arc<Log>;
    n: int32;
    constructor(log: Arc<Log>, n: int32) { this.log = log.clone(); this.n = n; }
    @drop end(this: mut<K>): void { mark(this.log, this.n); }
}
function check(log: Arc<Log>, d: int32): void {
    mark(log, d);
    if (d > 9) throw new Error("no");
}
function* steps(): Sequence<int32> { try { yield 1; } finally { throw new Error("seq"); } }
function f(log: Arc<Log>): K {
    try {
        { for (const x of steps()) { try { try { return new K(log, 1); } finally { check(log, 2); } } finally { check(log, 4); } } }
    } catch {  }
    return new K(log, 3);
}
export function run(): int32 {
    const log = new Arc<Log>(new Log());
    { const answer = f(log); }
    return log.value.n.load();
}