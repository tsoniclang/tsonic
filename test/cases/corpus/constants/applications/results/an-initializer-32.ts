function size(): uint32 { return 32; }
const k: uint32 = size();
const j: int32 = k === 0 ? 1 << k : 5;
export function run(): int32 { return j; }