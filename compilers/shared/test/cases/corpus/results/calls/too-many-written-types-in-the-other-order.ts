function g<T>(x: T) { return f(); }
function f() { return g<int32, int32>(1); }
export function run(): int32 { return 1; }