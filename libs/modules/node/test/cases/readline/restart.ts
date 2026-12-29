import { startsWith } from "common:text";
import { ReadLineOptions, createInterface } from "node:readline";
import { PassThrough } from "node:stream";
import { stdout } from "node:process";

export async function main(): Task<void> {
    const input = new PassThrough();
    const feed = input.clone();
    const reader = createInterface(new ReadLineOptions(move(input)));
    const first = reader.lines();
    try {
        const overlap = reader.lines();
        throw new Error("second sequence accepted");
    } catch (error) {
        if (!error.message.startsWith("ERR_INVALID_STATE:")) throw move(error);
    }
    reader.pause();
    await feed.write("first\n");
    reader.resume();
    for await (const line of move(first)) {
        stdout().write(line + "\n");
        break;
    }
    const second = reader.lines();
    reader.write("typed\n");
    for await (const line of move(second)) {
        stdout().write(line + "\n");
        break;
    }
    const third = reader.lines();
    await feed.write("third\n");
    await feed.end();
    for await (const line of move(third)) {
        stdout().write(line + "\n");
    }
    if (!reader.isClosed()) throw new Error("missing end");
    reader.close();
    feed.close();
}
