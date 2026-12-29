class Box { n: int32; constructor(n: int32) { this.n = n; } }
export function run(): int32 { const f = (n: int32) => new Box(n); const b = f(2); return b.n; }