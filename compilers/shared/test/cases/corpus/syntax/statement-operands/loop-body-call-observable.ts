class Counter {
    n: int32;
    constructor() { this.n = 0; }
    inc(this: mut<Counter>): void { this.n += 1; }
}
export function run(): int32 {
    let c = new Counter();
    for (let i: int32 = 0; i < 4; i += 1) c.inc();
    return c.n;
}