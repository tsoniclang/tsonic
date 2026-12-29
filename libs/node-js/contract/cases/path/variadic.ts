import { join as textJoin } from "common:text";
import { stdout } from "node:process";
import { join, resolve, sep } from "node:path";
import { join as posixJoin, resolve as posixResolve } from "node:path/posix";
import { join as winJoin, resolve as winResolve } from "node:path/win32";

function paths(...parts: Slice<string>): void {
    if (join(...parts) !== parts.textJoin(sep())) throw new Error("host");
    if (posixJoin(...parts) !== "a/b/c/d/e/f/g/h/i") throw new Error("posix");
    if (winJoin(...parts) !== "a\\b\\c\\d\\e\\f\\g\\h\\i") throw new Error("win");
    if (resolve(...parts) !== resolve("a/b/c/d/e/f/g/h/i")) throw new Error("host absolute");
    if (posixResolve(...parts) !== posixResolve("a/b/c/d/e/f/g/h/i")) throw new Error("posix absolute");
    if (winResolve(...parts) !== winResolve("a/b/c/d/e/f/g/h/i")) throw new Error("win absolute");
}

export function main(): void {
    const all: string[] = ["left", "a", "b", "c", "d", "e", "f", "g", "h", "i", "right"];
    const middle: string[] = ["a", "b", "c", "d", "e", "f", "g", "h", "i"];
    paths(...middle);
    const sub = all.slice(1, 10);
    paths(...sub);
    if (join("abc") !== "abc" || posixJoin("abc") !== "abc" || winJoin("abc") !== "abc") throw new Error("one");
    if (posixJoin() !== "." || winJoin() !== "." || posixResolve() !== posixResolve(".") || winResolve() !== winResolve(".")) throw new Error("empty variants");
    const none = all.slice(2, 2);
    if (join(...none) !== "." || posixResolve(...none) !== posixResolve(".") || winJoin(...none) !== ".") throw new Error("empty slice");
    if (join() !== "." || resolve() !== resolve(".")) throw new Error("empty");
    if (join("a", "b", "c", "d", "e", "f", "g", "h", "i") !== middle.textJoin(sep())) throw new Error("nine");
    stdout().write("variadic paths ok\n");
}
