import { byteCount } from "common:text";
function size(s: string): uint32 { return s.byteCount(); }
export function run(): uint32 { const s: string = "ab"; let k: uint32 = 0; while (k < 3) { k += comptime(size(s)); } return k; }