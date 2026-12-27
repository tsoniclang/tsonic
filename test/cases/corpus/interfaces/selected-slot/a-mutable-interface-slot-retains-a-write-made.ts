interface Counter {
    change(this: mut<this>, by: int32): int32;
    current(): int32;
}
class Meter implements Counter {
    n: int32;
    constructor() { this.n = 41; }
    change(this: mut<Meter>, by: int32): int32 { this.n += 1; return this.n / by; }
    current(): int32 { return this.n; }
}
function change(counter: mut<Counter>, by: int32): int32 { return counter.change(by); }
export function run(by: int32): int32 {
    let counter: Counter = new Meter();
    try { return change(counter, by); } catch (error) { return counter.current(); }
}