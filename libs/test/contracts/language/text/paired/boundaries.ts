import { comptime } from "lang:comptime";
import { at8, at16, byteCount, fromCode, slice } from "common:text";

function check(text: string): boolean {
    const first = text.at8(1);
    const last = text.at16(3);
    const scalar = fromCode(0x10000);
    return scalar !== null && first !== null && last !== null && text.byteCount() === 6 &&
        text.at8(2) === null && text.at16(2) === null &&
        text.slice(first, last) === scalar;
}

export function run(text: string): boolean {
    return comptime(check("p𐀀!")) && check(text);
}
