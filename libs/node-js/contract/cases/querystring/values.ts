import { parse, stringify, escape, unescape, ParseOptions } from "node:querystring";
import { stdout } from "node:process";
export function main(): void {
    const result = parse("a=1&b=+&a=%E2%82%AC&&=3&noequals");
    stdout().write(stringify(result) + "\n");
    stdout().write(escape("a €+") + "\n");
    stdout().write(unescape("%FF%20%A") + "\n");
    let options = new ParseOptions();
    options.maxKeys = 2;
    stdout().write(stringify(parse("a=1&&a=2&b=3", options)) + "\n");
}
