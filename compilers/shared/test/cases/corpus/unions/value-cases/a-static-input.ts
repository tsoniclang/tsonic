function f<N extends comptime<int32>>(x: int32): int32 { switch (x) { case N: return 1; case 7: return 2; default: return 3; } }
export function run(): int32 { return f<4>(4) * 10 + f<4>(7); }