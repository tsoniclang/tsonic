function outer<T extends ImplicitlyCopyable>(x: T): T { const f = (y: T) => y; return f(x); }
export function run(): int32 { return outer(4); }