import { ReadLineOptions } from "node:readline";
import { createInterface } from "node:readline/promises";
import { PassThrough } from "node:stream";
import { stdout } from "node:process";

export async function main(): Task<void> {
    const input = new PassThrough();
    const feed = copy(input);
    const output = new PassThrough();
    const sink = copy(output);
    let options = new ReadLineOptions(move(input));
    options.output = move(output);
    options.prompt = "edit> ";
    options.terminal = true;
    const rl = createInterface(move(options));
    if (rl.getPrompt() !== "edit> ") throw new Error("prompt");
    const pendingFirst = rl.question("First: ");
    await feed.write("ab\x1b[DXé\x7f\r");
    const first = await move(pendingFirst);
    if (first !== "aXb") throw new Error("cursor insert and scalar backspace");
    const pendingSecond = rl.question("Again: ");
    await feed.write("\x1b[A\r");
    const second = await move(pendingSecond);
    if (second !== "aXb") throw new Error("history up");
    rl.close();
    feed.close();
    sink.close();
    stdout().write("history ok\n");
}
