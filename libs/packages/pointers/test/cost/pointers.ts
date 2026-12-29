import { unsafe } from "lang:unsafe";
import { AllocatedList } from "@tsonic/pointers";
import { hrtime, stdout } from "node:process";
import { Arena } from "./arena";

function batch(seed: uint32): uint32 {
    const arena = new Arena(4095);
    let left = unsafe(() => new AllocatedList<uint32, Arena>(arena));
    let right = unsafe(() => new AllocatedList<uint32, Arena>(arena));
    for (let i: uint32 = 0; i < 1024; i += 1) {
        left.push(seed + i);
        right.push(seed + 1024 - i);
    }
    let sum = arena.used();
    for (const value of left.slice()) {
        sum += value;
    }
    for (const value of right.slice()) {
        sum += value;
    }
    return sum;
}

export async function bench(name: string): Task<void> {
    if (name !== "arena") {
        throw new Error("Unknown arena case");
    }
    let total: uint32 = 0;
    const start = hrtime();
    for (let i: uint32 = 0; i < 256; i += 1) {
        total += batch(i);
    }
    stdout().write(`${hrtime() - start} ${total}\n`);
}
