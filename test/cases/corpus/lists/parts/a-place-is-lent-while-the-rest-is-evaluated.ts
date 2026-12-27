class Box { n: int32; constructor(n: int32) { this.n = n; } }
function change(box: mut<Box>): int32 { box.n = 9; return 1; }
export function run(): int32 { let p = new Box(5); const [a, b] = [p, change(p)]; return a.n * 10 + b; }