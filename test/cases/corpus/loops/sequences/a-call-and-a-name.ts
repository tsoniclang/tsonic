function* inner(): Sequence<int32> { yield 1; yield 2; }
function* outer(): Sequence<int32> { yield 0; yield* inner(); const rest = inner(); yield* move(rest); }
export function run(): int32 { let sum: int32 = 0; for (const item of outer()) sum = sum * 10 + item; return sum; }