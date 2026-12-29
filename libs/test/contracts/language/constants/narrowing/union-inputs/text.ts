import { byteCount } from "common:text";
function tx(x: string | null): uint32 { return x === null ? 7 : x.byteCount(); }
export function run(): uint32 { const x: string | null = "ab"; return comptime(tx(x)); }