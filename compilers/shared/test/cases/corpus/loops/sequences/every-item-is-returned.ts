function* numbers(): Sequence<int32> { yield 1; }
export function run(): int32 { for (const item of numbers()) return item; }