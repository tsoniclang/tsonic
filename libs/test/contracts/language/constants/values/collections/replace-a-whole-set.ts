import { Set } from "common:collections";
function compute(): boolean {
    let seen = new Set<string>();
    seen.insert("first");
    const old = replace(seen, new Set<string>());
    return old.contains("first") && !seen.contains("first");
}
const result = compute();
export function run(): boolean { return result; }
export function direct(): boolean { return compute(); }