import { end, find, findLast } from "common:text";
function compute(): boolean {
    const s = "abc";
    const b = s.find("b");
    if (b === null) return false;
    const first = s.find("", b);
    const last = s.findLast("");
    if (first === null || last === null) return false;
    return first === b && last === s.end() && s.find("z") === null;
}
const result = compute();
export function run(): boolean { return result; }