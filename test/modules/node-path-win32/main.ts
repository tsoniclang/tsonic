import { basename, dirname, extname, join, normalize } from "node:path/win32";

export function main(): void {
    const value = join("a", "b.txt");
    if (value !== "a\\b.txt" || dirname(value) !== "a") throw new Error("join");
    if (basename(value) !== "b.txt" || extname(value) !== ".txt") throw new Error("name");
    if (normalize(value) !== value) throw new Error("normalize");
}
