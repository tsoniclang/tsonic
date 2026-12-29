import { hash } from "node:crypto";
import { stdout } from "node:process";

export function main(): void {
    const value = hash("sha256", "abc");
    stdout().write(`${value}\n`);
}
