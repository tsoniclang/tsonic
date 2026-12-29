import { literal } from "common:pattern";
export function run(t: string): boolean { const r = /a/; const s = r; return r.test(t) && s.test(t); }