import { startsWith } from "common:text";
import { hash } from "node:crypto";
import { stdout } from "node:process";

export function main(): void {
    try {
        hash("sha999", "abc");
        stdout().write("not thrown\n");
    } catch (error) {
        if (error.message.startsWith("ERR_CRYPTO_INVALID_DIGEST: ")) {
            stdout().write("true\n");
        } else {
            stdout().write("false\n");
        }
    }
}
