import { byteCount } from "common:text";
function size(s: string): uint32 { return s.byteCount(); }
export function run(): uint32 { const s: string = "ab"; if (comptime(size(s)) === 2) { return 1; } }