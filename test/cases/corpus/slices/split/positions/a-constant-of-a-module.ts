function fill(part: mut<Slice<int32>>, n: int32): void { for (let i: uint32 = 0; i < part.count; i += 1) part[i] = n; }
function total(part: Slice<int32>): int32 { let n = 0; for (const x of part) n = n * 10 + x; return n; }
const table: int32[3] = [1, 2, 3];
export function run(): int32 { const [low, high] = table.split(1); return total(low) * 100 + total(high); }