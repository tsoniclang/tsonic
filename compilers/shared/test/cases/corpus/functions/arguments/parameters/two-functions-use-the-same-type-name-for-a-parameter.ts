function first(Int32: int32): int32 { return Int32 + 1; }
function second(Int32: int32): int32 { return Int32 * 2; }
export function run(n: int32): int32 { return second(first(n)); }