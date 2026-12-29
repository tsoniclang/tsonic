import { join } from "node:path";
import { stdout } from "node:process";

export function main(): void {
    stdout().write(`${join("a", "b", "..", "c")}\n`);
    stdout().write(`${join("a", "", "b")}\n`);
    stdout().write(`${join("", "", "")}\n`);
    stdout().write(`${join("a", "..", "..", "b")}\n`);
    stdout().write(`${join("a", "b", "..", "..", "c")}\n`);
    stdout().write(`${join("a", "", "..", "b")}\n`);
}
