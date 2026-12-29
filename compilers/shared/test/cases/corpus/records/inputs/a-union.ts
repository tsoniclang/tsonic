function f({ a }: { a: int32 } | { b: int32 }): int32 { return a; }
export function run(): int32 { return f({ a: 1 }); }