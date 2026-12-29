import { end, offset16 } from "common:text";
function compute(): string {
    const s = "abc";
    try { const value = s.offset16("xy".end()); }
    catch (e) { return e.message; }
    return "no error";
}
const result = compute();
export function run(): string { return result; }