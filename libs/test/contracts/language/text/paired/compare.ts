import { comptime } from "lang:comptime";
import { compare } from "common:text";

function check(text: string): boolean {
    return text.compare("p") === 1 && text.compare("p𐀀") === 1 &&
        text.compare("p𐀁") === -1 && text.compare("p𐀀!") === 0;
}

export function run(text: string): boolean {
    return comptime(check("p𐀀!")) && check(text);
}
