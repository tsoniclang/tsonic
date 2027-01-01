import { after, next as textNext, code, previous, end, start } from "common:text";
function compute(): boolean {
    const s = "a😀c";
    const last = s.end();
    const c = s.previous(last);
    const hit = s.after(s.start(), "a😀");
    if (c === null || hit === null) return false;
    if (s.previous(s.start()) !== null || s.textNext(last) !== null || s.code(last) !== null) return false;
    const next = s.textNext(c);
    return next !== null && next.compare(last) === 0 && hit.compare(c) === 0 && (s.code(c) ?? 0) === 99 && s.after(s.start(), "c") === null;
}
const result = compute();
export function run(): boolean { return result; }