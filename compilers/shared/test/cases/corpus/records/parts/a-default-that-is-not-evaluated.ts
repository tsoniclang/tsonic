class Count { n: int32; constructor() { this.n = 0; } }
function next(c: mut<Count>): int32 { c.n += 1; return c.n; }
function make(x: int32 | null): { a: int32 | null } { return { a: x }; }
export function run(x: int32 | null): int32 { let c = new Count(); const { a = next(c) } = make(x); return a * 10 + c.n; }