import { appendFileSync } from "node:fs";
import { setExitCode } from "node:process";
import { setImmediate } from "node:timers/promises";

export async function main(): Task<void> {
    setExitCode(3);
    await setImmediate();
    appendFileSync("trace", "resumed\n");
}
