import { createInterface, ReadLineOptions } from "node:readline";
import { PassThrough } from "node:stream";
import { stdout } from "node:process";

async function questions(data: string, both: boolean): Task<void> {
    const stream = new PassThrough();
    const feed = stream.clone();
    const reader = createInterface(new ReadLineOptions(move(stream)));
    const pending = reader.question("one? ");
    await feed.write(data);
    await feed.end();
    stdout().write("1 " + await move(pending) + "\n");
    if (both) {
        stdout().write("2 " + await reader.question("two? ") + "\n");
    } else {
        for await (const line of reader.lines()) {
            stdout().write("2 " + line + "\n");
        }
    }
    reader.close();
    feed.close();
}

async function order(): Task<void> {
    const stream = new PassThrough();
    const feed = stream.clone();
    const reader = createInterface(new ReadLineOptions(move(stream)));
    const one = reader.question("one? ");
    const two = reader.question("two? ");
    await feed.write("a\nb\nc\nd\n");
    await feed.end();
    if (await move(two) !== "b") throw new Error("second question");
    if (await move(one) !== "a") throw new Error("first question");
    for await (const value of reader.lines()) {
        if (value !== "c") throw new Error("third line");
        break;
    }
    if (await reader.question("last? ") !== "d") throw new Error("remaining line");
    reader.close();
    feed.close();
}

export async function main(): Task<void> {
    await order();
    await questions("a\nb\n", true);
    await questions("a\nb", true);
    await questions("a\nb\n", false);
    await questions("a\nb", false);
}
