function f<T extends int8 | int32>(x: T, xs: int32[4]): int32 { const b: T = 64; const i = uint32(b * 4); return xs[i]; }
export function run(): int32 { return f(int32(1), [5, 6, 7, 8]); }