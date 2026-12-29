function two<T, U>(x: T, y: U, n: int32): int32 { if (n === 0) return 0; return 1 + two<U>(y, 5, n - 1); }
export function run(): int32 { return two("a", true, 0) + two(1, 2, 1); }