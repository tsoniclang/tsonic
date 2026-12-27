class Log { n: Atomic<int32>; constructor() { this.n = new Atomic<int32>(0); } }
class Part {
    log: Shared<Log>;
    digit: int32;
    constructor(log: Shared<Log>, digit: int32) { this.log = copy(log); this.digit = digit; }
    @drop end(this: mut<Part>): void { this.log.value.n.store(this.log.value.n.load() * 10 + this.digit); }
}
class SetUp {
    a: Part;
    b: Part;
    ready: boolean;
    constructor(log: Shared<Log>, first: boolean, fail: boolean) {
        if (first) this.a = new Part(log, 1);
        this.b = new Part(log, 2);
        this.a = new Part(log, 3);
        if (fail) throw new Error("stopped");
        this.ready = true;
        this.observe();
    }
    observe(): void {
        this.a.log.value.n.store(this.a.log.value.n.load() * 10 + this.a.digit + this.b.digit);
    }
}
export function run(first: boolean, fail: boolean): int32 {
    const log = new Shared<Log>(new Log());
    try { const value = new SetUp(log, first, fail); }
    catch { return log.value.n.load(); }
    return log.value.n.load();
}