type U = { n: int32, a: int32 } | { n: int32, b: string };
function f(x: U): int32 { return x.n; }
export function run(b: boolean): int32 { const u: U = { n: 4, a: 1 }; const v: U = { n: 5, b: "x" }; return b ? f(u) : f(v); }