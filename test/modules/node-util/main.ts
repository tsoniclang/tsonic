import { format, inspect } from "node:util";

export function main(): void {
    if (format("hi %s", "there") !== "hi there") throw new Error("format");
    if (inspect("abc").isEmpty) throw new Error("inspect");
}
