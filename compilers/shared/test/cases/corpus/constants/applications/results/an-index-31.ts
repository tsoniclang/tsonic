function size(): uint32 { return 31; }
export function run(): int32 { const h: (v: int32[32]) => int32 = v => v[comptime(size())]; return h(new int32[32]()); }