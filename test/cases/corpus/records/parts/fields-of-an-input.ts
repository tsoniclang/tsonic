export function run(n: int32): int32 { return f({ a: n, b: "xy" }); }
function f(p: { a: int32, b: string }): int32 { const { a, b } = p; return b === "xy" ? a : 0; }