class Counter { n: int32; constructor() { this.n = 0; } }
class Ticket {
    tally: mut<Counter>;
    constructor(tally: mut<Counter>) { this.tally = tally; }
    @drop release(this: mut<Ticket>): void { this.tally.n += 1; }
}
function reserve(counter: mut<Counter>, busy: boolean): void {
    let ticket: Ticket;
    if (busy) ticket = new Ticket(counter);
}
function count(busy: boolean): int32 {
    let counter = new Counter();
    reserve(counter, busy);
    return counter.n;
}
export function run(): int32 { return comptime(count(true) * 10 + count(false)); }