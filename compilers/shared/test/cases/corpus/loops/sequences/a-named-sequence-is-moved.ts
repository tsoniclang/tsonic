function* numbers(): Sequence<int32> { yield 1; }
export function run(): int32 { let sum: int32 = 0; const all = numbers(); for (const item of move(all)) sum = sum + item; return sum; }