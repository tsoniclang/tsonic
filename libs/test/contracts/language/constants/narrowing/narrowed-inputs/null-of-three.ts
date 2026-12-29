import { byteCount } from "common:text";
function size(n: string | uint32): uint32 { return is<string>(n) ? n.byteCount() : n; }
export function run(): uint32 { const y: uint32 | string | null = null; if (y !== null) { return comptime(size(y)); } return 1; }