import { Set } from "common:collections";
function compute(): boolean {
    let s = new Set<string>();
    return s.remove("absent");
}
const result = compute();
export function run(): boolean { return result; }