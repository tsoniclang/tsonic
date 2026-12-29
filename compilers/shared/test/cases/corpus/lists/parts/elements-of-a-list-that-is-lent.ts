class Box { n: int32; constructor(n: int32) { this.n = n; } }
function f(l: Box[]): int32 { const [a, b] = l; return a.n * 10 + b.n; }
export function run(): int32 { return f([new Box(1), new Box(2)]); }