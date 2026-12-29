import { find, findLast, slice, start } from "common:text";
function compute(): string {
    const s = "aba";
    const b = s.find("b", s.start());
    const a = s.findLast("a");
    if (a === null || b === null) return "";
    return s.slice(b) + "|" + s.slice(s.start(), a);
}
const result = compute();
export function run(): string { return result; }