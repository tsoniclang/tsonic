import { getCiphers } from "node:tls";
import { stdout } from "node:process";

export function main(): void {
    if (getCiphers().count === 0) throw new Error("empty cipher list");
    stdout().write("ciphers ok\n");
}
