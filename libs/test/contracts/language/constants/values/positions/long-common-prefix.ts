import { after, compare, contains, endsWith, find, findLast, slice, start, startsWith } from "common:text";
function compute(): boolean {
    const prefix = "1234567812345678123456781234567812345678123456781234567812345678";
    const value = prefix + "x";
    const hit = value.after(value.start(), prefix);
    return (
        hit !== null &&
        value.slice(hit) === "x" &&
        value.startsWith(prefix) &&
        value.find("z") === null &&
        value.contains("x") &&
        value.findLast("z") === null &&
        !prefix.endsWith(value) &&
        value.compare(value) === 0 &&
        value.compare(prefix) > 0 &&
        prefix.compare(value) < 0
    );
}
const result = compute();
export function run(): boolean {
    return result;
}
