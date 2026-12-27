function f<T extends uint32 | uint8>(x: T): int32 { const a: int32[] = [5, 6]; return a[x]; }
export function run(): int32 { return f(uint8(1)); }