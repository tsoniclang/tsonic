function f() { return g<string>("a", 1); }
function g<T, U>(x: T, y: U) { return 5; }
export function run(): int32 { return f(); }