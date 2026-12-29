import { RegExp, literal } from "common:pattern";
export function run(p: string, text: string): string {
    try { return new RegExp(p).test(text) ? "yes" : "no"; }
    catch { return "invalid"; }
}