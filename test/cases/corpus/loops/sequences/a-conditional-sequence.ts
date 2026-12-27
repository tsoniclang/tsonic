function* one(): Sequence<int32> { yield 1; }
function* two(): Sequence<int32> { yield 2; }
export function run(first: boolean): int32 { let sum: int32 = 0; for (const item of first ? one() : two()) sum = sum + item; return sum; }