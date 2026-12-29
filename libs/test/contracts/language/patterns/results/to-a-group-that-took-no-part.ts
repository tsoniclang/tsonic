import { literal } from "common:pattern";
import { find } from "common:text";
export function run(t: string): string { const m = /(?:(a)|b)\1c/.find(t); if (m === null) return "none"; const g = m.group(0); return g === null ? "null" : "<" + g + ">"; }