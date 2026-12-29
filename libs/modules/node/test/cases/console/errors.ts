import { startsWith } from "common:text";
import { Console, ConsoleOptions } from "node:console";
import { PassThrough, Writable } from "node:stream";
import { stdout } from "node:process";

export async function main(): Task<void> {
    let badOptions = new ConsoleOptions();
    badOptions.colorMode = "rainbow";
    try {
        const bad = new Console(badOptions);
        throw new Error("invalid color accepted");
    } catch (error) {
        if (!error.message.startsWith("ERR_INVALID_ARG_VALUE:")) throw move(error);
        stdout().write("invalid color\n");
    }

    const closedOut = new PassThrough();
    const closedWriter = new Writable(closedOut.clone());
    let closedOptions = new ConsoleOptions();
    closedOptions.stdout = closedWriter.clone();
    closedOptions.stderr = closedWriter.clone();
    closedOptions.colorMode = "never";
    closedOptions.ignoreErrors = false;
    const closedConsole = new Console(closedOptions);
    closedOut.close();
    try {
        await closedConsole.log("lost");
        throw new Error("closed stream accepted");
    } catch (error) {
        if (!error.message.startsWith("ERR_STREAM_DESTROYED:")) throw move(error);
        stdout().write("closed error\n");
    }
    closedWriter.close();
    closedOut.close();

    const ignoredOut = new PassThrough();
    const ignoredWriter = new Writable(ignoredOut.clone());
    let ignoredOptions = new ConsoleOptions();
    ignoredOptions.stdout = ignoredWriter.clone();
    ignoredOptions.stderr = ignoredWriter.clone();
    ignoredOptions.colorMode = "never";
    ignoredOptions.ignoreErrors = true;
    const ignoredConsole = new Console(ignoredOptions);
    ignoredOut.close();
    await ignoredConsole.log("ignored");
    await ignoredConsole.warn("ignored");
    ignoredWriter.close();
    ignoredOut.close();

    stdout().write("closed ignored\n");
    stdout().write("errors ok\n");
}
