const j = f(1);
function f(x: int32): int32 { try { return x << k; } catch { } }
const k: uint32 = 3;
export function run(): int32 { return j; }