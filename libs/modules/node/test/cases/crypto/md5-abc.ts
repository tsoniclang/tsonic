import { hash } from "node:crypto";
import { stdout } from "node:process";

export function main(): void {
    const value = hash("md5", "abc");
    stdout().write(`${value}\n`);
}
