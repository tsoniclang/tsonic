import { RegExp, literal } from "common:pattern";
export function run(p: string, f: string, t: string): string { try { return new RegExp(p, f).test(t) ? "yes" : "no"; } catch { return "wrong"; } }