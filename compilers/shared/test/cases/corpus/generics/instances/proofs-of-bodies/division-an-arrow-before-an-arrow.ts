function generic<N extends comptime<int32>>(x: int32): int32 { const g: (v: int32) => int32 = v => 1 / v; const h: (v: int32) => int32 = v => v / N; try { return g(x) + h(x); } catch { return 77; } }
function ordinary(x: int32): int32 { const m: int32 = 2; const g: (v: int32) => int32 = v => 1 / v; const h: (v: int32) => int32 = v => v / m; try { return g(x) + h(x); } catch { return 77; } }
export function run(): int32 { return generic<2>(0); }
export function plain(): int32 { return ordinary(0); }