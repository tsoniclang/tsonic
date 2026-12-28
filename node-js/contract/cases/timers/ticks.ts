import { setImmediate, setTimeout, setInterval, schedulerWait, TimerOptions } from "node:timers/promises";
import { stdout } from "node:process";

export async function main(): Task<void> {
    let options = new TimerOptions();
    await setImmediate(options);
    await setTimeout(1, options);
    let first: uint32 = 123;
    for await (const tick of setInterval(1, options)) {
        first = tick;
        break;
    }
    if (first !== 0) throw new Error("first default tick");
    options.ref = true;
    let count: uint32 = 0;
    for await (const tick of setInterval(2, options)) {
        if (tick !== count) throw new Error("tick");
        count += 1;
        if (count === 3) break;
    }
    if (count !== 3) throw new Error("interval");
    await schedulerWait(1);
    stdout().write("done\n");
}
