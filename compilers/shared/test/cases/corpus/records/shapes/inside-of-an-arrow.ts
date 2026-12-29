type U = { n: int32, a: int32 } | { n: int32, b: int32 };
export function run(): int32 { const u: U = { n: 4, a: 1 }; const f = (): int32 => u.n; return f(); }