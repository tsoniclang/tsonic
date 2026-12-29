interface Shape { area(): int32; }
class Square implements Shape { area(): int32 { return 1; } }
async function pause(): Task<int32> { return 1; }
export async function run(): Task<Shape> { try { return new Square(); } finally { await pause(); } }