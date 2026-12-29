import { choose, sleep } from "./later.js";

export async function main(): Task<void> {
    choose(3);
    await sleep(1);
}
