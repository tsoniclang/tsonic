class Box { n: int32; constructor(n: int32) { this.n = n; } }
function take({ a, b }: owned<{ a: Box, b: Box }>): Box { let c = move(a); c.n = c.n * 10 + b.n; return move(c); }
export function run(): int32 { return take({ a: new Box(3), b: new Box(4) }).n; }