interface Shape { area(): int32; }
class Square implements Shape { area(): int32 { return 1; } }
async function* rows(): AsyncSequence<Shape> { yield new Square(); }
async function pause(): Task<int32> { return 1; }
export async function run(): Task<int32> { let sum: int32 = 0; for await (const row of rows()) { const n = await pause(); sum += row.area() + n; } return sum; }