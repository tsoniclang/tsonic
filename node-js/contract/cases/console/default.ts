import { log, dir, count, countReset, group, groupEnd, clear, timeEnd, Console, assert, debug, error, info, time, timeLog, trace, warn } from "node:console";

export async function main(): Task<void> {
    await clear();
    time("running");
    await timeLog("running", "part %s", "one");
    await timeEnd("running");
    await assert(true, "silent");
    await assert(false, "free %s", "a");
    await warn("warn %s", "w");
    await error("error %s", "e");
    await trace("trace %s", "t");
    await info("information %s", "x");
    await debug("debug %s", "y");

    await log("head %s", "a");
    await group("block");
    await count("x");
    const single = new Console(null);
    await single.count("x");
    await count("x");
    countReset("x");
    await dir("text");
    await groupEnd();
    await count("x");
}
