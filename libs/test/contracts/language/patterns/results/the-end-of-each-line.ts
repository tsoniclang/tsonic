import { literal } from "common:pattern";
import { end, offset16, start } from "common:text";
export function run(t: string): string { let r = ""; for (const m of /^.*$/m.findAll(t)) r += `${t.offset16(m.start())}-${t.offset16(m.end())}:${m.text()};`; return r; }