function g(n: int32, ...v: Slice<int32>): int32 { return n; }
function g(n: int32 | null, m: string): int32 { return 0; }
export function run(): int32 { let total = 0; let x: int32 | null = 3; for (let i = 0; i < 3; i += 1) { if (x === null) break; total += g(x) + g(x, 1, 2); x = i === 1 ? null : 4; } return total; }