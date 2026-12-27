class Empty {}
class Counter {
    n: int32;
    constructor() { this.n = 0; }
    take(this: mut<Counter>): int32 { this.n += 1; return this.n; }
}
export function run(): int32 {
    let c = new Counter();
    const pair: { a: int32, z: int32 } = { z: c.take(), a: c.take() };
    const record = { y: { ...pair, m: c.take() }, empty: new Empty(), x: c.take() };
    return record.y.z * 1000 + record.y.a * 100 + record.y.m * 10 + record.x;
}