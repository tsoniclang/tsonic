type Page = { w: int32 };
export function run(page: Page): uint32 { const a = new int32[page.w](); let total: uint32 = 0; for (const x of a) total += 1; return total; }