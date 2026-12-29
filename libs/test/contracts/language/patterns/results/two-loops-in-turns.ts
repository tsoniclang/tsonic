import { literal } from "common:pattern";
const p = /\d/;
export function run(t: string, u: string): string { let r = ""; for (const a of p.findAll(t)) for (const b of p.findAll(u)) r += a.text() + b.text() + " "; return r; }