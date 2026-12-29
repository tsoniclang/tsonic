function f() { return g<int32, int32>(1); }
function g<T>(x: T) { return f(); }
export function run(): int32 { return 1; }