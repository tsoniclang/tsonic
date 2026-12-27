function set(b: mut<int32 | null>): void { b = 1; }
export function f(m: mut<int32 | null>, other: int32): int32 { if (m !== null) return -1; const p: borrow<int32> = m ?? other; set(m); return p; }