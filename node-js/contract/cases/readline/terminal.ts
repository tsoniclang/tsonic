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
    const pending = rl.question("Name: ");
    await feed.write("abc\x7f\r");
    const answer = await move(pending);
    if (answer !== "ab") throw new Error("backspace editing");
    rl.close();
    feed.close();
    sink.close();
    stdout().write("edited=" + answer + "\n");
}
