import { isAbsolute, normalize } from "node:path";
import { stdout } from "node:process";

export function main(): void {
    if (normalize("///a/..//b/../../c//") !== "/c/") throw new Error("absolute parents");
    if (normalize("a//..//..//déjà/../a..b//") !== "../a..b/") throw new Error("relative parents");
    if (normalize("a//..//") !== "./") throw new Error("empty relative directory");
    stdout().write(`${normalize("a/../b")}\n`);
    stdout().write(`${normalize("a/./b")}\n`);
    stdout().write(`${normalize("a//b")}\n`);
    stdout().write(`${normalize("a/b/..")}\n`);
    stdout().write(`${normalize("a/../../b")}\n`);
    stdout().write(`${normalize("")}\n`);
    stdout().write(`${isAbsolute("/foo")}\n`);
    stdout().write(`${isAbsolute("foo/bar")}\n`);
    stdout().write(`${isAbsolute("./foo")}\n`);
    stdout().write(`${isAbsolute("/")}\n`);
}
