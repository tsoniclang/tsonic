import { start } from "common:text";
function compare(): string {
    try { return "abc".start().compare("abd".start()) === 0 ? "equal" : "different"; }
    catch (e) { return e.message; }
}
const result = compare();
export function run(): string { return result; }