import { end, slice, start } from "common:text";
function compute(): string {
    const s = "abc";
    try {
        const value = s.slice(s.start(), "abcd".end());
    } catch (e) {
        return e.message;
    }
    return "no error";
}
const result = compute();
export function run(): string {
    return result;
}
