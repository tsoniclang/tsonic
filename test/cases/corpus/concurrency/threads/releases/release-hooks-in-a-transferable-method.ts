class Log { n: Atomic<int32>; constructor() { this.n = new Atomic<int32>(0); } }
type Trace = Shared<Log>;
function mark(trace: Trace, digit: int32): void { trace.value.n.store(trace.value.n.load() * 10 + digit); }
class K {
    log: Trace;
    n: int32;
    constructor(log: Trace, n: int32) { this.log = copy(log); this.n = n; }
    @drop close(this: mut<K>): void { mark(this.log, this.n); }
}
class A {
    clear(items: mut<K[]>, entries: mut<Map<int32, K>>): void {
        items.clear();
        entries.clear();
    }
}
function send<T extends Sendable>(x: owned<T>): T { return move(x); }
export function run(): int32 {
    const log = new Shared<Log>(new Log());
    let items: K[] = [new K(log, 1)];
    let entries = new Map<int32, K>();
    entries.set(0, new K(log, 2));
    const a = send(new A());
    a.clear(items, entries);
    return log.value.n.load();
}