function stop(): never { return stop(); }
function g(x: int32 | null): int32 { const y = x ?? stop(); return y; }
export function f(): int32 { return g(4); }