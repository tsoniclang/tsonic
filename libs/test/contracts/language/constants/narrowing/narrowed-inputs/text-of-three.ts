import { byteCount } from "common:text";
function size(s: string): uint32 { return s.byteCount(); }
export function run(): uint32 { const x: uint32 | string | null = "abc"; if (is<string>(x)) { return comptime(size(x)); } return 1; }