import { find, start } from "common:text";
function compare(): boolean {
    const first = "abc".start();
    const second = "abc".find("b");
    if (second === null) return false;
    return first.compare("abc".start()) === 0 && first.compare(second) !== 0 && second.compare(second) === 0;
}
const result = compare();
export function run(): boolean { return result; }