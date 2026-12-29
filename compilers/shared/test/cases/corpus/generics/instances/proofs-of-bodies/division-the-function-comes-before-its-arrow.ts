function generic<N extends comptime<int32>>(x: int32): int32 { const y = x / N; const g: (v: int32) => int32 = v => 1 / v; try { return g(x) + y; } catch { return 77; } }
function ordinary(x: int32): int32 { const m: int32 = 2; const y = x / m; const g: (v: int32) => int32 = v => 1 / v; try { return g(x) + y; } catch { return 77; } }
export function run(): int32 { return generic<2>(0); }
export function plain(): int32 { return ordinary(0); }