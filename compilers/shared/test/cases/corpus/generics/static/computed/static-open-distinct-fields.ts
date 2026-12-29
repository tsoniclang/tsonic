type Page = { w: uint32, h: uint32 };
function f<N extends comptime<uint32>>(): uint32 { const p: Page = { w: N, h: N }; const a: int32[p.w] = new int32[p.h](); let total: uint32 = 0; for (const x of a) total += 1; return total; }
export function run(): uint32 { return f<3>(); }