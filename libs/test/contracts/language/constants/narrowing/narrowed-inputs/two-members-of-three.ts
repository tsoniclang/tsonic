import { byteCount } from "common:text";
function size(n: string | uint32): uint32 { return is<string>(n) ? n.byteCount() : n; }
export function run(): uint32 { const x: uint32 | string | null = "abc"; if (x !== null) { return comptime(size(x)); } return 1; }