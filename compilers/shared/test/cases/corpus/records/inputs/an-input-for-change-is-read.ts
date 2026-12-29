class Box { n: int32; m: int32; constructor(n: int32) { this.n = n; this.m = 1; } }
function f({ n, m }: mut<Box>): int32 { return n + m; }
export function run(): int32 { let b = new Box(3); return f(b); }