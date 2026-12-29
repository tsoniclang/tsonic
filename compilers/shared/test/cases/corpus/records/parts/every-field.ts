function make(n: int32): { a: int32, b: string } { return { a: n, b: "xy" }; }
export function run(n: int32): string { const { a, b } = make(n); return a === 1 ? b : "other"; }