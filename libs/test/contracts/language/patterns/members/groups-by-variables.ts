import { literal } from "common:pattern";
import { find } from "common:text";
export function run(t: string): string { const m = /(a)/.find(t); const n: uint32 = 1; const k = "y"; return m === null ? "" : (m.group(n) ?? m.group(k) ?? ""); }