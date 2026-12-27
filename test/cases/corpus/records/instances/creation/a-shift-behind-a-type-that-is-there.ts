function f<T, N extends comptime<uint32>>(x: T): int32 { if (is<string>(x)) { return 1 << N; } return 0; }
export function run(): int32 { return f<string, 32>("a"); }