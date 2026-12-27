function size(): uint32 { return 32; }
const k: uint32 = size();
function f(x: int32[32]): int32 { try { return x[k]; } catch { return 7; } }
const j = f(new int32[32]());
export function run(): int32 { return j; }