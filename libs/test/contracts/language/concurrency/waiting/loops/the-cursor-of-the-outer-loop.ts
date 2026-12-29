import { Map } from "common:collections";
function* g(m: owned<Map<string, string[]>>): Sequence<string> { for (const { key, value } of m) for (const s of value) { yield "-"; yield `${key}${s}`; } }
export function run(): string { let all = ""; let m = new Map<string, string[]>(); m.set("a", ["x", "y"]); m.set("b", ["z"]); for (const s of g(move(m))) all = `${all}${s}`; return all; }