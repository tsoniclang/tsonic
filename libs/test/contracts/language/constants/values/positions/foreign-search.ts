import { find, end } from "common:text";
function compute(): string {
    const s = "abc";
    try {
        const value = s.find("b", "abcd".end());
    } catch (e) {
        return e.message;
    }
    return "no error";
}
const result = compute();
export function run(): string {
    return result;
}
