import { basename } from "node:path";
import { stdout } from "node:process";

export function main(): void {
    stdout().write(`[${basename("a", "a")}]\n`);
    stdout().write(`[${basename("/a/b/")}]\n`);
    stdout().write(`[${basename("")}]\n`);
}
