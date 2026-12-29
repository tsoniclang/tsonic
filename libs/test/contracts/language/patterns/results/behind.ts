import { literal } from "common:pattern";
import { find } from "common:text";
export function run(t: string): string { const m = /(?<=(\d+)(\d+))$/.find(t); if (m === null) return "none"; const g = m.group(1); return g === null ? "null" : "<" + g + ">"; }