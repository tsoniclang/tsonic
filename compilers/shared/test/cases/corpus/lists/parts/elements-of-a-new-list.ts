class Box { n: int32; constructor(n: int32) { this.n = n; } }
function make(): Box[] { return [new Box(1), new Box(2), new Box(3)]; }
export function run(): int32 { const [a, , c] = make(); return a.n * 10 + c.n; }