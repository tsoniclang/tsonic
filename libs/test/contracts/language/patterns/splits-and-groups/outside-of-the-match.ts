import { literal } from "common:pattern";
import { find, offset16, start } from "common:text";
export function run(t: string): string { const m = /(?<=(a))b/.find(t); if (m === null) return "none"; const at = m.groupStart(1); return at === null ? "null" : `${t.offset16(at)}${t.offset16(m.start())}`; }