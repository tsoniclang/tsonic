type Page = { w: int32 };
const page: Page = { w: 6 };
export function run(): uint32 { const w = page.w; const a: int32[page.w] = new int32[w](); let total: uint32 = 0; for (const x of a) total += 1; return total; }