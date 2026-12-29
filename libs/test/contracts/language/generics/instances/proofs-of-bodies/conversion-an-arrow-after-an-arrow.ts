import { toInt8 } from "common:checked";
function generic<N extends comptime<int32>>(x: int32): int32 { const h: (v: int32) => int32 = v => int32(toInt8(N)); const g: (v: int32) => int32 = v => int32(toInt8(v)); try { return g(x) + h(x); } catch { return 77; } }
function ordinary(x: int32): int32 { const m: int32 = 2; const h: (v: int32) => int32 = v => int32(toInt8(m)); const g: (v: int32) => int32 = v => int32(toInt8(v)); try { return g(x) + h(x); } catch { return 77; } }
export function run(): int32 { return generic<2>(300); }
export function plain(): int32 { return ordinary(300); }