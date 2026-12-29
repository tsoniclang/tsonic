import { Map } from "common:collections";
function compute(): boolean {
    let m = new Map<string, int32>();
    const old = m.replace("a", 2);
    return old === null && m["a"] === 2;
}
const result = compute();
export function run(): boolean { return result; }