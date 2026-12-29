type U = { a: int32, n: string } | { a: int32, n: boolean };
function f(u: U): int32 { return is<{ a: int32, n: string }>(u) ? 1 : 2; }
export function run(): int32 { const s = { a: 1 }; return f({ ...s, n: "x" }) * 10 + f({ ...s, n: true }); }