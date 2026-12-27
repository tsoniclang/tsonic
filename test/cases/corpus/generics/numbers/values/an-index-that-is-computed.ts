function four<T extends int8 | int32>(x: T): T { return x * 4; }
function f<T extends int8 | int32>(x: T, xs: int32[4]): int32 { return xs[comptime(uint32(four<T>(64)))]; }
export function run(): int32 { return f(int32(1), [5, 6, 7, 8]); }