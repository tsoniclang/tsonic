function one(x: int32): int32 { return x + 1; }
function pick(b: boolean): (x: int32) => int32 { return b ? one : (x: int32): int32 => x * 2; }
export function f(a: int32): int32 { return pick(a > 2)(a) * 10 + pick(a <= 2)(a); }