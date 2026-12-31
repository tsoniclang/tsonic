import { comptime } from "lang:comptime";
import { split } from "common:text";

function check(text: string): boolean {
    const parts = text.split("𐀀");
    return parts.len() === 2 && parts[0] === "p" && parts[1] === "!";
}

export function run(text: string): boolean {
    return comptime(check("p𐀀!")) && check(text);
}
