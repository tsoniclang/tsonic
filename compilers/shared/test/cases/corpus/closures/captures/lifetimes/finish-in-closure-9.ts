function hold<T>(t: owned<T>): int32 { const k = move((): int32 => { const s: borrow<T> = t; return 1; }); return k(); }
export function f(n: int32): int32 { return hold<int32>(n); }