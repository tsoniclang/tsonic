function stop(x: mut<int32 | null>): never { x = null; return stop(x); }
function g(x: mut<int32 | null>, flag: boolean): int32 { if (x === null) return 0; flag ? stop(x) : 0; return x; }
export function f(): int32 { let x: int32 | null = 3; return g(x, false); }