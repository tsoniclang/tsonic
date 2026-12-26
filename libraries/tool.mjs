import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export function runtime() { return fileURLToPath(new URL("../src/runtime/", import.meta.url)); }
export function program() {
    const info = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
    return "tsonic-csharp " + info.version;
}
