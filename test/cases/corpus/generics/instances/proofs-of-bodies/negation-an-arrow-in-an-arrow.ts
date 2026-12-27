function generic<N extends comptime<int32>>(x: int32): int32 { const h: (v: int32) => int32 = v => { const y = checked(-N); const g: (w: int32) => int32 = w => checked(-w); return g(v) + y; }; try { return h(x); } catch { return 77; } }
function ordinary(x: int32): int32 { const m: int32 = 2; const h: (v: int32) => int32 = v => { const y = checked(-m); const g: (w: int32) => int32 = w => checked(-w); return g(v) + y; }; try { return h(x); } catch { return 77; } }
export function run(): int32 { return generic<2>(-2147483648); }
export function plain(): int32 { return ordinary(-2147483648); }