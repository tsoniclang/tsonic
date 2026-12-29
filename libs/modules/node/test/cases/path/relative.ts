import { relative } from "node:path";
import { stdout } from "node:process";

export function main(): void {
    stdout().write(`${relative("a/b", "a/c")}\n`);
    stdout().write(`${relative("a/b/c", "a/d")}\n`);
    stdout().write(`${relative("a/b", "a/b")}\n`);
    stdout().write(`${relative("a/b/c", "a/b/d")}\n`);
    stdout().write(`${relative("a", "a/b")}\n`);
    stdout().write(`${relative("a/b", "a")}\n`);
}
