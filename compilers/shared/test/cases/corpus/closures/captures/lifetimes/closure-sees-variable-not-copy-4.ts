function adder(a: owned<int32>): (b: int32) => int32 { return move((b) => a + b); }
export function f(a: int32): int32 { const x = adder(a); const y = adder(10); return x(1) * 100 + y(2); }