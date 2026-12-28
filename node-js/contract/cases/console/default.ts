import { Console } from "node:console";

export async function main(): Task<void> {
    const output = new Console(null);
    await output.clear();
    output.time("running");
    await output.timeLog("running", "part %s", "one");
    await output.timeEnd("running");
    await output.assert(true, "silent");
    await output.assert(false, "free %s", "a");
    await output.warn("warn %s", "w");
    await output.error("error %s", "e");
    await output.trace("trace %s", "t");
    await output.info("information %s", "x");
    await output.debug("debug %s", "y");

    await output.log("head %s", "a");
    await output.group("block");
    await output.count("x");
    const single = new Console(null);
    await single.count("x");
    await output.count("x");
    output.countReset("x");
    await output.dir("text");
    await output.groupEnd();
    await output.count("x");
}
