class Box { n: int32; constructor(n: int32) { this.n = n; } }
function make(): Box[3] { return [new Box(1), new Box(2), new Box(3)]; }
export function run(): int32 { const [, b] = make(); return b.n; }