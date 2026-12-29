class Count { n: int32; constructor() { this.n = 0; } }
function next(c: mut<Count>): { a: int32, b: int32 } { c.n += 1; return { a: c.n, b: c.n * 2 }; }
export function run(): int32 { let c = new Count(); const { a, b } = next(c); return c.n * 100 + a * 10 + b; }