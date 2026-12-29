import { literal } from "common:pattern";
import { find } from "common:text";
export function run(t: string): string { const m = /a/.find(t); if (m === null) return ""; const n = m; return n.text(); }