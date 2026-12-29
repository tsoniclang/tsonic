import { size } from "files";
export function f(): int32 { const n = comptime(size("a")); return n; }