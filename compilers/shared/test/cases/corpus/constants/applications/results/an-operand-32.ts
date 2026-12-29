function size(): uint32 { return 32; }
export function run(): int32 { const h: (v: int32) => int32 = v => v << comptime(size()); return h(1); }