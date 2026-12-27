function* numbers(): Sequence<int32> { yield 1; }
async function pause(): Task<void> {}
export async function run(): Task<int32> { let sum: int32 = 0; for (const item of numbers()) { await pause(); sum = sum + item; } return sum; }