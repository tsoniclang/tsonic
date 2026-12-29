function size<K extends comptime<uint32>>(): uint32 { return K; }
type Page = { w: uint32 };
function f<N extends comptime<uint32>>(): uint32 { const page: Page = { w: N }; return size<page.w>(); }
export function run(): uint32 { return f<3>(); }