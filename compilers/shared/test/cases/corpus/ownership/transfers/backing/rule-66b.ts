class Counter { n: int32; constructor() { this.n = 0; } next(this: mut<Counter>): void { this.n++; } }
export function run(c: Counter): void { c.next(); }