function f(x: { a: int32 } | { a: int32, b: int32 } | null): int32 { switch (x) { case null: return 0; case has<{ a: int32 }>: return x.a; } }
export function run(): int32 { return f({ a: 3 }); }