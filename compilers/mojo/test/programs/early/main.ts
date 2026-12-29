import { print, sleep } from "./later.js";

// The entry fails before it waits for anything.
export async function main(): Task<void> {
    print("begins");
    const count: int32 = 0;
    if (count === 0) {
        throw new Error("at once");
    }
    await sleep(1);
}
