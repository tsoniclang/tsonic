import { RegExp, literal } from "common:pattern";
const pattern: RegExp | null = /a/;
function read(p: RegExp | null, t: string): int32 { return p === null ? 0 : p.test(t) ? 8 : 1; }
export function run(t: string): int32 { return read(pattern, t); }