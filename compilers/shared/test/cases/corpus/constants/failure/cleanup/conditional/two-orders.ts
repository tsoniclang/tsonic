class Counter { n: int32; constructor() { this.n = 0; } }
class Ticket {
    tally: mut<Counter>;
    constructor(tally: mut<Counter>) { this.tally = tally; }
    @drop release(this: mut<Ticket>): void { this.tally.n += 1; }
}
class Pair {
    a: origins<Ticket, first>;
    b: origins<Ticket, second>;
    ready: boolean;
    constructor(first: mut<Counter>, second: mut<Counter>, reverse: boolean, fail: boolean) {
        if (reverse) { this.b = new Ticket(second); this.a = new Ticket(first); }
        else { this.a = new Ticket(first); this.b = new Ticket(second); }
        if (fail) throw new Error("stopped");
        this.ready = true;
    }
}
function count(reverse: boolean): int32 {
    let a = new Counter();
    let b = new Counter();
    try { const pair = new Pair(a, b, reverse, true); }
    catch { return a.n * 10 + b.n; }
    return 0;
}
export function run(): int32 { return comptime(count(true) * 100 + count(false)); }