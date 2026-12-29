import { literal } from "common:pattern";
import { replaceAll } from "common:text";
export function run(t: string): uint32 { let n: uint32 = 0; const s = t.replaceAll(/a/, (m) => { n += 1; return ""; }); return n; }