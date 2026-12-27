function read(x: boolean | int32 | string): int32 { return is<int32>(x) ? x : is<boolean>(x) && x ? 1 : 0; }
function both(x: boolean | int32): int32 { return read(x); }
export function run(): int32 { return both(true) + both(false) + both(6); }