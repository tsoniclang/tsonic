const w: uint32 = 3;
export function run(): uint32 { const a = new int32[w === 0 ? 0 : w === 3 ? w - 1 : w + 1](); return a.slice(0).count; }