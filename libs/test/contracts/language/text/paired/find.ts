import { comptime } from "lang:comptime";
import { at8, at16, end, find, offset8, offset16 } from "common:text";

function check(text: string): boolean {
    const at = text.find("!");
    const wide = text.find("𐀀!");
    if (at === null || wide === null || text.offset16(at) !== 3 || text.offset8(wide) !== 1) {
        return false;
    }
    const empty = text.find("", text.end());
    const again = text.find("𐀀!", wide);
    return empty !== null && text.offset16(empty) === 4 && again !== null &&
        text.offset16(again) === 1 && text.find("𐀀!", at) === null &&
        text.at8(2) === null && text.at16(2) === null;
}

export function run(text: string): boolean {
    return comptime(check("p𐀀!")) && check(text);
}
