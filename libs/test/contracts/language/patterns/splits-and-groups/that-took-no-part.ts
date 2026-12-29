import { literal } from "common:pattern";
import { find } from "common:text";
export function run(t: string): string { const m = /(?<x>a)|b/.find(t); if (m === null) return "none"; return m.group("x") === null && m.groupEnd("x") === null ? "null" : "text"; }