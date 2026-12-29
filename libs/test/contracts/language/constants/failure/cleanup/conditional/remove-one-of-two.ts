import { Map } from "common:collections";
class Counter { n: int32; constructor() { this.n = 0; } }
class Ticket {
    tally: mut<Counter>;
    constructor(tally: mut<Counter>) { this.tally = tally; }
    @drop release(this: mut<Ticket>): void { this.tally.n += 1; }
}
function count(): int32 {
    let a = new Counter();
    let b = new Counter();
    {
        let tickets = new Map<string, Ticket>();
        tickets.set("a", new Ticket(a));
        tickets.set("b", new Ticket(b));
        tickets.remove("a");
    }
    return a.n * 10 + b.n;
}
export function run(): int32 { return comptime(count()); }