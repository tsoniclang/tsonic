import { byteCount } from "common:text";
function size(s: string): uint32 { return s.byteCount(); }
function q<N extends comptime<uint32>>(): uint32 { return N; }
export function run(): uint32 { const s = "ab"; const m = comptime(size(s)); return q<m>(); }