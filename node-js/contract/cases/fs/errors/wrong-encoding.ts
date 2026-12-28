import { startsWith } from "common:text";
import { mkdtempSync, readFileSync, rmSync, RmOptions, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { stdout } from "node:process";

export function main(): void {
    const folder = mkdtempSync(join(tmpdir(), "case-"));
    try {
        const path = join(folder, "encoding.txt");
        writeFileSync(path, "x");
        try {
            readFileSync(path, "");
            stdout().write("not thrown\n");
        } catch (error) {
            stdout().write(`${error.message.startsWith("ERR_INVALID_ARG_VALUE: ")}\n`);
        }
    } finally {
        let options = new RmOptions();
        options.recursive = true;
        rmSync(folder, options);
    }
}
