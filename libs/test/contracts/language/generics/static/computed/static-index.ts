import { Index } from "common:index";
function f<N extends comptime<uint32>>(): uint32 { const width = N + 1; const a: uint32[width] = new uint32[width](); const i = Index.from<width>(N); if (i === null) return 99; return i.of(a); }
export function run(): uint32 { return f<2>(); }