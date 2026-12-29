import { Map } from "common:collections";
function* g(m: owned<Map<string, int32>>): Sequence<string> { for (const { key, value } of m) { yield key; yield `${key}${value}`; } }
export function run(): string { let all = ""; let m = new Map<string, int32>(); m.set("a", 1); m.set("b", 2); for (const s of g(move(m))) all = `${all}${s}`; return all; }