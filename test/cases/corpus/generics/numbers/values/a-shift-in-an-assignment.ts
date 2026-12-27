function f<T extends int8 | int32, N extends comptime<uint32>>(x: T): T { const at: uint32 = N; let y = x; y <<= at; return y; }
export function run(): int32 { return f<int32, 8>(1); }