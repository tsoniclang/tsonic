import { end, offset8 } from "common:text";
function compute(): string {
    const s = "abc";
    try {
        const value = s.offset8("abcd".end());
    } catch (e) {
        return e.message;
    }
    return "no error";
}
const result = compute();
export function run(): string {
    return result;
}
