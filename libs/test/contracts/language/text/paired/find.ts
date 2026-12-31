import { comptime } from "lang:comptime";
import { find, offset16 } from "common:text";

function check(text: string): boolean {
    const at = text.find("!");
    return at !== null && text.offset16(at) === 3;
}

export function run(text: string): boolean {
    return comptime(check("p𐀀!")) && check(text);
}
