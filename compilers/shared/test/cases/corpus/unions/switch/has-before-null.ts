function f(x: { a: int32 } | null): int32 { switch (x) { case has<{ a: int32 }>: return x.a; case null: return 0; } }
export function run(): int32 { return f({ a: 3 }); }