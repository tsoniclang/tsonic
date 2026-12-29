import { literal } from "common:pattern";
export function run(t: string): string { let r = ""; for (const m of /[)}`"]/.findAll(t)) r += m.text(); return r; }