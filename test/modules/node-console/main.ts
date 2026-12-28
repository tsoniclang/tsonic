import { Console, ConsoleOptions } from "node:console";

export async function main(): Task<void> {
    const options = new ConsoleOptions();
    const sink = new Console(options);
    await sink.log("ok");
    await sink.info("info");
    await sink.warn("warn");
    await sink.error("error");
}
