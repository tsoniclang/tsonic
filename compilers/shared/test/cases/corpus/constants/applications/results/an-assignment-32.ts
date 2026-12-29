function size(): uint32 { return 32; }
const k: uint32 = size();
function f(x: int32): int32 { let y = x; y <<= k; return y; }
const j = f(1);
export function run(): int32 { return j; }