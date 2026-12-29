import { replaceAll } from "common:text";
function compute(): string {
    try { return "abc".replaceAll("", "x"); }
    catch (e) { return e.message; }
}
const result = compute();
export function run(): string { return result; }