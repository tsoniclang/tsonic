import { Set } from "common:collections";
function* g(m: owned<Set<string>>): Sequence<string> { for (const key of m) { yield "-"; yield key.clone(); } }
export function run(): string { let all = ""; let m = new Set<string>(); m.insert("a"); m.insert("b"); for (const s of g(move(m))) all = `${all}${s}`; return all; }