import { RegExp, literal } from "common:pattern";
function make(): RegExp { return /z/; }
function count(p: RegExp, s: string): int32 { return p.test(s) ? 1 : 0; }
export function run(t: string): int32 { return count(comptime(make()), t) + count(comptime(make()), t); }