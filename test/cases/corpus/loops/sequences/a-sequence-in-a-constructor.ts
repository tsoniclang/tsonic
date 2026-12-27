function* numbers(): Sequence<int32> { yield 1; }
class Sum { total: int32; constructor() { let sum: int32 = 0; for (const item of numbers()) sum = sum + item; this.total = sum; } }
export function run(): int32 { return new Sum().total; }