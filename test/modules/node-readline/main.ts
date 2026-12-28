import { Readable, PassThrough } from "node:stream";
import { createInterface } from "node:readline";

export function main(): void {
    const input = Readable.from("line");
    const output = new PassThrough();
    const lines = createInterface(move(input), move(output));
    lines.setPrompt("p>");
    if (lines.getPrompt() !== "p>") throw new Error("prompt");
    lines.close();
}
