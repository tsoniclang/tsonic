import { relative } from "node:path";
import { stdout } from "node:process";

export function main(): void {
    stdout().write(`[${relative("/a/b", "/a/b")}]\n`);
    stdout().write(`[${relative("/a", "/a/b/c")}]\n`);
}
