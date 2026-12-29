function two<T extends Copy, U extends Copy>(x: T, y: U, n: int32): int32 { if (n === 0) return 0; return 1 + two(x, y, n - 1); }
export function run(): int32 { return two("a", true, 3); }