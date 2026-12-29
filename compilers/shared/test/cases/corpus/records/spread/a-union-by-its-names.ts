type U = { a: int32 } | { a: int32, b: int32 } | string;
function f(u: U): int32 { if (is<{ a: int32, b: int32 }>(u)) return u.a * 10 + u.b; return 0; }
export function run(): int32 { const s = { a: 1 }; return f({ ...s, b: 2 }) * 100 + f({ ...s }); }