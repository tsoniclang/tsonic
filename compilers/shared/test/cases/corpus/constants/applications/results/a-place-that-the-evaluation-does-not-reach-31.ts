function size(): uint32 { return 31; }
const k: uint32 = size();
export function f(x: int32, b: boolean): int32 { if (b) return 1; return x << k; }
export const j = f(1, true);