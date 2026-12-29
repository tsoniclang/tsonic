import { byteCount } from "common:text";
function text(s: owned<string>): void {}
function size(s: string): uint32 { return s.byteCount(); }
export function run(): uint32 { const s: string = "ab"; text(move(s)); return comptime(size(s)); }