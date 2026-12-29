function twice(x: uint32): uint32 { return x * 2; }
export function run(x: uint32): uint32 { const a = new int32[twice(x)](); let total: uint32 = 0; for (const x of a) total += 1; return total; }