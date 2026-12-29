import { at16, offset16, slice } from "common:text";
function compute(): boolean {
    const text = "1234567812345678123456781234567812345678123456781234567812345678😀x";
    const mark = text.at16(66);
    return mark !== null && text.offset16(mark) === 66 && text.slice(mark) === "x" && text.at16(65) === null;
}
const result = compute();
export function run(): boolean { return result; }