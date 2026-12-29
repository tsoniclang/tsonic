function f<T, B extends comptime<boolean>>(x: T): int32 { if (B) return 1; return 2 + g<T, B>(x); }
function g<T, B extends comptime<boolean>>(x: T): int32 { if (B) return f<T[], B>([]); return 5; }
export function run(): int32 { return f<int32, true>(1) * 10 + f<int32, false>(1); }