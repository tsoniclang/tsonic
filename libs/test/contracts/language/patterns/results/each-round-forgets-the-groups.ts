import { literal } from "common:pattern";
import { find } from "common:text";
export function run(t: string): string { const m = /(a(b)?)+/.find(t); if (m === null) return "none"; const g = m.group(2); return g === null ? "null" : "<" + g + ">"; }