function f<T extends int32 | float64>(x: int32): T { return T(x); }
export function run(): int32 { return f<int32>(3) + int32(f<float64>(4)); }