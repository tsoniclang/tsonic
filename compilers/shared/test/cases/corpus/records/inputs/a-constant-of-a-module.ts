function f({ a, b }: { a: int32, b: int32 }): int32 { return a * b; }
const size: int32 = f({ a: 3, b: 4 });
export function run(): int32 { return size; }