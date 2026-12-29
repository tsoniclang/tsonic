function f<T extends Copy>(x: T) { if (is<int32>(x)) return "str"; return x; }
export function run(): int32 { return f("a"); }