import { end, start } from "common:text";
function compute(): boolean {
    const s = "a😀c";
    const last = s.end();
    const c = last.previous();
    const hit = s.start().after("a😀");
    if (c === null || hit === null) return false;
    if (s.start().previous() !== null || last.next() !== null || last.code() !== null) return false;
    const next = c.next();
    return next !== null && next === last && hit === c && (c.code() ?? 0) === 99 && s.start().after("c") === null;
}
const result = compute();
export function run(): boolean { return result; }