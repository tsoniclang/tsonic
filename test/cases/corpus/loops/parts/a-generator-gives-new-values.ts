class Box { n: int32; constructor(n: int32) { this.n = n; } }
function* make(): Sequence<{ box: Box, k: int32 }> { yield { box: new Box(1), k: 2 }; yield { box: new Box(3), k: 4 }; }
export function run(): int32 { let kept: Box[] = []; let sum = 0; for (const { box, k } of make()) { kept.push(move(box)); sum += k; } for (const { n } of kept) sum = sum * 10 + n; return sum; }