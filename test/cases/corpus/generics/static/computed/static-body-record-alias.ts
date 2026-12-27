type Page = { w: uint32 };
function f<N extends comptime<uint32>>(): uint32 { const page: Page = { w: N }; const w = page.w; const a = new int32[w](); let total: uint32 = 0; for (const x of a) total += 1; return total; }
export function run(): uint32 { return f<3>(); }