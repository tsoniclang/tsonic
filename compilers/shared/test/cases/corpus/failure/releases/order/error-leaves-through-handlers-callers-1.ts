function deep(n: int32): int32 { if (n === 0) throw new Error("end"); return deep(n - 1) + 1; }
export function f(n: int32): int32 { try { return deep(n); } catch { return -1; } }