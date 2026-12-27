function adder(k: int32): (x: int32) => int32 { return x => x + k; }
export function g(): int32 { let n: int32 = 1; const f = adder(n); n = 2; return f(1); }