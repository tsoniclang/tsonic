function same<T>(x: T, y: T, read: (x: T) => int64): int64 { return read(x); }
export function run(): int64 { const b: int64[2] = [1, 2]; return same([4000000000, 1], b, x => x[0]); }