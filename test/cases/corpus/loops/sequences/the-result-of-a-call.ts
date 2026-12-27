function* numbers(): Sequence<int32> { yield 1; yield 2; yield 3; }
export function run(): int32 { let sum: int32 = 0; for (const item of numbers()) sum = sum + item; return sum; }