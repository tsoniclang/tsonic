import { start } from "common:text";
function compute(): boolean {
    const s = "a😀c";
    const end = s.end();
    const c = end.previous();
    const hit = s.start().after("a😀");
    if (c === null || hit === null) return false;
    if (s.start().previous() !== null || end.next() !== null || end.code !== null) return false;
    const next = c.next();
    return next !== null && next === end && hit === c && (c.code ?? 0) === 99 && s.start().after("c") === null;
}
const result = compute();
export function run(): boolean { return result; }