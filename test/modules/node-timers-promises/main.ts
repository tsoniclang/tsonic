import { setImmediate, setTimeout } from "node:timers/promises";

export async function main(): Task<void> {
    await setImmediate();
    await setTimeout(1);
}
