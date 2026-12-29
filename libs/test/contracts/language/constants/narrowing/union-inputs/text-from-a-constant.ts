import { byteCount } from "common:text";
function tx(x: string | null): uint32 { return x === null ? 7 : x.byteCount(); }
const g: string = "abc";
export function run(): uint32 { const x: string | null = g; return comptime(tx(x)); }