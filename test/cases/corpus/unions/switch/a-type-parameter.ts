function f<T extends ImplicitlyCopyable>(x: T | null): int32 { switch (x) { case null: return 0; case is<T>: return 1; } }
export function run(): int32 { return f<int32>(2) + f<string>(null); }