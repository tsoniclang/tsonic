import { byteCount } from "common:text";
function size(s: string): uint32 { return s.byteCount(); }
function text(s: owned<string>): void {}
export function run(): uint32 { const s: string = "ab"; const f = (): uint32 => comptime(size(s)); text(move(s)); return f(); }