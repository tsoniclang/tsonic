import { extname } from "node:path";
import { stdout } from "node:process";

export function main(): void {
    stdout().write(`${extname("foo/bar/baz.txt")}\n`);
    stdout().write(`${extname("foo/bar/baz")}\n`);
    stdout().write(`${extname("foo/bar/.hidden")}\n`);
    stdout().write(`${extname("foo/bar/baz.")}\n`);
    stdout().write(`${extname("foo/bar/.hidden.txt")}\n`);
    stdout().write(`${extname("foo/bar/a.b.c")}\n`);
}
