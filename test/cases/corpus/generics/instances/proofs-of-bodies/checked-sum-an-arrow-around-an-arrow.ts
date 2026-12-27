function generic<N extends comptime<int32>>(x: int32): int32 { const h: (v: int32) => int32 = v => { const g: (w: int32) => int32 = w => checked(N + 1); return checked(v + 1) + g(v); }; try { return h(x); } catch { return 77; } }
function ordinary(x: int32): int32 { const m: int32 = 2; const h: (v: int32) => int32 = v => { const g: (w: int32) => int32 = w => checked(m + 1); return checked(v + 1) + g(v); }; try { return h(x); } catch { return 77; } }
export function run(): int32 { return generic<2>(2147483647); }
export function plain(): int32 { return ordinary(2147483647); }