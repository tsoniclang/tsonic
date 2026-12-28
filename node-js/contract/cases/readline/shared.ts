import { createInterface as createPromised } from "node:readline/promises";
import { PassThrough } from "node:stream";
import { stdout } from "node:process";

export async function main(): Task<void> {
    const input = new PassThrough();
    const writer = copy(input);
    const output = new PassThrough();
    const outputHandle = copy(output);
    const iface = createPromised(move(input), move(output));
    const lines = iface.lines();
    const pending = iface.question("name? ");
    await writer.write("bob\n");
    const answer = await move(pending);
    if (answer !== "bob") throw new Error("answer");
    await writer.write("carol\n");
    await writer.end();
    let first = "";
    let lineCount: uint32 = 0;
    for await (const line of move(lines)) {
        if (lineCount === 0) {
            first = line;
        } else {
            throw new Error("extra line");
        }
        lineCount += 1;
    }
    if (lineCount !== 1 || first !== "carol") {
        throw new Error("lines");
    }
    iface.close();
    writer.close();
    outputHandle.close();
    stdout().write("readline-shared ok\n");
}
