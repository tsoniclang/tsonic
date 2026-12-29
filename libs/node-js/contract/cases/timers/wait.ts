import { setTimeout } from "node:timers/promises";
import { stdout } from "node:process";

export async function main(): Task<void> {
    stdout().write("before\n");
    await setTimeout(20);
    stdout().write("after\n");
    const first = waitAndPrint("first", 40);
    const second = waitAndPrint("second", 5);
    await move(second);
    await move(first);
}

async function waitAndPrint(name: owned<string>, milliseconds: uint32): Task<void> {
    await setTimeout(milliseconds);
    stdout().write(name + "\n");
}
