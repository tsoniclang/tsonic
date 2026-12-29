import { literal } from "common:pattern";
import { replaceAll } from "common:text";
export function run(t: string): string { const r = /a/; return t.replaceAll(r, (m) => m.text().replaceAll(r, "b")); }