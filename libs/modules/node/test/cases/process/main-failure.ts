import { onUncaughtException, stdout } from "node:process";
import { setImmediate } from "node:timers/promises";

// The listener receives the failure of main, and the program ends without one.
export async function main(): Task<void> {
    onUncaughtException((message: string, code: string): void => {
        stdout().write("listener " + message + "\n");
    });
    await setImmediate();
    stdout().write("main\n");
    throw new Error("stop");
}
