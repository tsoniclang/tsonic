export function at<T extends int32 | float64, N extends comptime<uint32>>(x: T[4]): T { return x[N]; }
export function f(x: int32[4]): int32 { return at<int32, 5>(x); }