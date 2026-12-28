import { existsSync, readFileSync, statSync } from "node:fs";

export function main(): void {
    if (!existsSync("package.json")) throw new Error("exists");
    const bytes = readFileSync("package.json");
    if (bytes.count === 0 || !statSync("package.json").isFile()) throw new Error("read");
}
