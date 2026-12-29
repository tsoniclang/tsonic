function size(): uint32 { return 32; }
const k: uint32 = size();
export function f(x: int32): int32 { if (true) return 1; return x << k; }
export const j = f(1);