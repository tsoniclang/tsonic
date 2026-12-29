function first<T extends Copy, U extends Copy>(x: T, y: U, n: int32): int32 { return n === 0 ? (is<string>(x) ? 1 : 2) : second(y, x, n - 1); }
function second<U extends Copy, T extends Copy>(x: U, y: T, n: int32): int32 { return n === 0 ? (is<string>(x) ? 3 : 4) : first<U>(x, y, n - 1); }
export function run(n: int32): int32 { return first("a", true, n); }