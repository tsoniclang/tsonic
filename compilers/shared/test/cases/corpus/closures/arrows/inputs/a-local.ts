function each(call: (n: int32, index: uint32) => int32): int32 { return call(3, 1); }
export function run(): int32 { const f = (n: int32): int32 => n; return each(f); }