import { start } from "common:text";
function compare(): string {
    try { return "abc".start() === "abd".start() ? "equal" : "different"; }
    catch (e) { return e.message; }
}
const result = compare();
export function run(): string { return result; }