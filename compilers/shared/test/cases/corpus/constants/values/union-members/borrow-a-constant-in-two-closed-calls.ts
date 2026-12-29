function make(): int32[3] { return new int32[3](); }
function list(): int32[] { return [3, 8]; }
function read(a: int32[3], b: int32[], x: int32): int32 { return a[0] + b[0] + x; }
function use<T>(x: T, n: int32): int32 { return read(comptime(make()), comptime(list()), n); }
export function run(): int32 { return use<int32>(7, 2) + use<boolean>(true, 3); }