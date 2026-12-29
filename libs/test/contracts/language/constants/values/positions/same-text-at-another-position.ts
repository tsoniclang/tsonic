import { find, start } from "common:text";
function compare(): boolean {
    const first = "abc".start();
    const second = "abc".find("b");
    if (second === null) return false;
    return first === "abc".start() && first !== second && !(second !== second);
}
const result = compare();
export function run(): boolean { return result; }