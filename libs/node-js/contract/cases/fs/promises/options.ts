import { startsWith } from "common:text";
import { watch } from "node:fs/promises";
import { WatchOptions } from "node:fs";
import { stdout } from "node:process";

export async function main(): Task<void> {
    const options = new WatchOptions();
    try {
        for await (const event of watch("missing-watch-file", options)) {
            throw new Error("unexpected watch event: " + event.eventType);
        }
        throw new Error("watch completed without error");
    } catch (error) {
        if (!error.message.startsWith("ENOENT")) throw move(error);
    }
    stdout().write("watch-options ok\n");
}
