import { escape, unescape, parse, stringify } from "node:querystring";

export function main(): void {
    if (unescape(escape("a b")) !== "a b") throw new Error("escape");
    const args = parse("a=1&b=2");
    if (stringify(args) !== "a=1&b=2") throw new Error("query");
}
