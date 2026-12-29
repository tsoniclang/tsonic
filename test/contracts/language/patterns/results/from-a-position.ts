import { literal } from "common:pattern";
import { end, find, offset16, start } from "common:text";
export function run(t: string): string { const p = /a/; const m = p.find(t); if (m === null) return "none"; const n = p.find(t, m.end()); return n === null ? "one" : `${t.offset16(n.start())}`; }