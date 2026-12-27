function f<T extends ImplicitlyCopyable>(x: T | null): int32 { switch (x) { case null: return 1; case has<{ a: int32 }>: return x.a; } }
export function run(): int32 { return 1; }