import { basename } from "node:path";
import { stdout } from "node:process";

export function main(): void {
    stdout().write(`${basename("foo/bar/baz.txt")}\n`);
    stdout().write(`${basename("foo/bar/baz.txt", ".txt")}\n`);
    stdout().write(`${basename("foo/bar/baz.txt", ".md")}\n`);
    stdout().write(`${basename("foo/bar/baz")}\n`);
    stdout().write(`${basename("foo/bar/")}\n`);
    stdout().write(`${basename("foo/bar/.hidden")}\n`);
}
