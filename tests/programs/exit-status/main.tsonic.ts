import { appendFileSync } from "node:fs";
import { setExitCode } from "node:process";

export function main(): void {
    setExitCode(3);
    appendFileSync("trace", "returned\n");
}
