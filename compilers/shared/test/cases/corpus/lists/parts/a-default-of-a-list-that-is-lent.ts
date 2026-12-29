function f(l: int32[]): int32 { const [a, b = 5] = l; return a * 10 + b; }
export function run(n: int32): int32 { return n === 0 ? f([1]) : f([1, 2]); }