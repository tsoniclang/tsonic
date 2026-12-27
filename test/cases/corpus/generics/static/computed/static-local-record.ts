type Page = { w: int32 };
export function run(): uint32 { const page: Page = { w: 5 }; const a = new int32[page.w](); let total: uint32 = 0; for (const x of a) total += 1; return total; }