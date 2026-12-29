type Page = { w: int32 };
const page: Page = { w: 5 };
function length(a: int32[page.w]): uint32 { let total: uint32 = 0; for (const x of a) total += 1; return total; }
export function run(): uint32 { return length(new int32[5]()); }