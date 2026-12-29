class Count { n: int32; constructor() { this.n = 0; } }
function next(c: mut<Count>): int32 { c.n += 1; return c.n; }
export function run(): int32 { let c = new Count(); const [a, , b] = [next(c), next(c), next(c)]; return a * 10 + b; }