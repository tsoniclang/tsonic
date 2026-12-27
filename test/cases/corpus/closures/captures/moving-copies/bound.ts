function f<T extends ImplicitlyCopyable>(x: T): T { const g = move((): T => x); const y = x; return g(); }
export function run(): int32 { return f<int32>(4); }