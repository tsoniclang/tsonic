import { startsWith } from "common:text";
import { createInterface, ReadLineOptions } from "node:readline";
import { PassThrough } from "node:stream";
import { stdout } from "node:process";

export async function main(): Task<void> {
    const input = new PassThrough();
    const feed = input.clone();
    const output = new PassThrough();
    const sink = output.clone();
    let options = new ReadLineOptions(move(input));
    options.output = move(output);
    options.prompt = "first> ";
    options.terminal = true;
    options.tabSize = 4;
    options.crlfDelay = 4294967295;
    const rl = createInterface(move(options));
    if (rl.getPrompt() !== "first> ") throw new Error("custom prompt");
    rl.setPrompt("second> ");
    if (rl.getPrompt() !== "second> ") throw new Error("changed prompt");
    rl.close();
    if (!rl.isClosed()) throw new Error("interface still open");
    feed.close();
    sink.close();

    const badInput = new PassThrough();
    const badFeed = badInput.clone();
    const badOutput = new PassThrough();
    const badSink = badOutput.clone();
    let bad = new ReadLineOptions(move(badInput));
    bad.output = move(badOutput);
    bad.tabSize = 0;
    try {
        const rejected = createInterface(move(bad));
        rejected.close();
        throw new Error("tabSize accepted");
    } catch (error) {
        if (!error.message.startsWith("ERR_OUT_OF_RANGE")) throw move(error);
    }
    badFeed.close();
    badSink.close();
    stdout().write("prompt=second> tabSize=0 rejected\n");
}
