import { literal } from "common:pattern";
const r = /a\/b/i;
const all = [/a/, /[\p{P}\p{S}]/];
export function run(t: string): boolean { return r.test(t) && all[1].test(t); }