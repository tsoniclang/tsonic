function size(): uint32 { return 32; }
const j = f(1);
function f(x: int32): int32 { try { return x << k; } catch { return 7; } }
const k: uint32 = size();
export function run(): int32 { return j; }