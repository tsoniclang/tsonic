function f() { return g<int32>(1); }
function g(x: int32) { return f(); }
export function run(): int32 { return 1; }