type U = { v: int32 | null, a: int32 } | { b: int32, v: int32 | null };
function f(x: U): int32 { return x.v === null ? 0 : x.v; }
export function run(): int32 { return f({ v: 3, a: 1 }) * 10 + f({ v: null, b: 1 }); }