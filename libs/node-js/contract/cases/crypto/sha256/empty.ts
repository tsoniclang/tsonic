import { hash } from "node:crypto";
import { stdout } from "node:process";

export function main(): void {
    const value = hash("sha256", "");
    stdout().write(`${value}\n`);
}
