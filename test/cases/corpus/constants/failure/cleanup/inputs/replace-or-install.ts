class Counter { n: int32; constructor() { this.n = 0; } }
class Ticket {
    tally: mut<Counter>;
    constructor(tally: mut<Counter>) { this.tally = tally; }
    @drop release(this: mut<Ticket>): void { this.tally.n += 1; }
}
class Pair {
    a: origins<Ticket, first | other>;
    b: origins<Ticket, second>;
    ready: boolean;
    constructor(first: mut<Counter>, second: mut<Counter>, other: mut<Counter>, early: boolean, fail: boolean) {
        if (early) this.a = new Ticket(first);
        this.b = new Ticket(second);
        this.a = new Ticket(other);
        if (fail) throw new Error("stop");
        this.ready = true;
    }
}
function test(early: boolean): int32 {
    let a = new Counter();
    let b = new Counter();
    let c = new Counter();
    try { const pair = new Pair(a, b, c, early, true); }
    catch { return a.n * 100 + b.n * 10 + c.n; }
    return 0;
}
export function run(): int32 { return comptime(test(true) * 1000 + test(false)); }