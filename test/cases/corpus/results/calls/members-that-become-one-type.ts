function f<T extends ImplicitlyCopyable>(x: T) { if (is<int32>(x)) return "str"; return x; }
export function run(): int32 { return f("a"); }