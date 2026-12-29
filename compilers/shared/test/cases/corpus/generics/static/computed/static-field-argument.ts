function size<K extends comptime<uint32>>(): uint32 { return K; }
type Page = { w: int32 };
export function run(): uint32 { const page: Page = { w: 8 }; return size<page.w>(); }