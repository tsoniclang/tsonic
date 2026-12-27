function size(): uint32 { return 31; }
const j = f(1);
function f(x: int32): int32 { return x << k; }
const k: uint32 = size();
export function run(): int32 { return j; }