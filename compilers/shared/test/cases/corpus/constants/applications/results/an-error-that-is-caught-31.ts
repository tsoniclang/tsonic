function size(): uint32 { return 31; }
const k: uint32 = size();
function f(x: int32): int32 { try { return x << k; } catch { return 7; } }
const j = f(1);
export function run(): int32 { return j; }