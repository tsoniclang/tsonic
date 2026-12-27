class Counter { n: int32; constructor() { this.n = 0; } }
class Ticket {
    tally: mut<Counter>;
    constructor(tally: mut<Counter>) { this.tally = tally; }
    @drop release(this: mut<Ticket>): void { this.tally.n += 1; }
}
function take(item: owned<Ticket>): void {}
function pass(item: owned<Ticket>, transfer: boolean): void {
    if (transfer) take(move(item));
}
function test(send: boolean): int32 {
    let log = new Counter();
    pass(new Ticket(log), send);
    return log.n;
}
export function run(): int32 { return comptime(test(true) * 10 + test(false)); }