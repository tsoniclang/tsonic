function twice(k: mut<() => void>): void { k(); k(); }
export function f(a: int32): int32 { let n = a; twice(() => { n = n * 2; }); return n; }