import { at8, byteCount, offset16, offset8, end as textEnd, slice, start, toBytes } from "common:text";
function compute(): boolean {
    const s = "a😀b";
    const b = s.at8(5);
    const end = s.at8(6);
    return b !== null && end !== null && s.offset8(b) === 5 && s.offset16(b) === 3
        && s.slice(b) === "b" && s.at8(2) === null && s.at8(3) === null && s.at8(4) === null
        && s.at8(7) === null && s.at8(4294967295) === null && end.compare(s.textEnd()) === 0
        && s.offset8(s.start()) === 0 && s.offset8(end) === s.byteCount() && s.byteCount() === s.toBytes().len();
}
const result = compute();
export function run(): boolean { return result; }