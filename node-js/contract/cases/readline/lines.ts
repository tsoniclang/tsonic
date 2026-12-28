import { Atomic } from "lang:threads";
import { createInterface as createReadline } from "node:readline";
import { createInterface as createPromised } from "node:readline/promises";
import { PassThrough, ReadableSource } from "node:stream";
import { stdout } from "node:process";

class ChunkedSource implements ReadableSource {
    private readonly step: Atomic<uint32>;

    constructor() {
        this.step = new Atomic<uint32>(0);
    }

    async read(): Task<uint8[] | null> {
        const current = this.step.load();
        this.step.store(current + 1);
        if (current === 0) {
            const data: uint8[] = [102, 105, 114, 115, 116, 13];
            return move(data);
        }
        if (current === 1) {
            const data: uint8[] = [10, 115, 101, 99, 111, 110, 100, 10];
            return move(data);
        }
        if (current === 2) {
            const data: uint8[] = [99, 97, 102, 195];
            return move(data);
        }
        if (current === 3) {
            const data: uint8[] = [169, 10, 240, 157];
            return move(data);
        }
        if (current === 4) {
            const data: uint8[] = [132, 158];
            return move(data);
        }
        return null;
    }

    close(): void {}
}

export async function main(): Task<void> {
    const readlineOut = new PassThrough();
    const readlineOutHandle = copy(readlineOut);
    const readline = createReadline(new ChunkedSource(), move(readlineOut));
    stdout().write("readline\n");
    let readlineLines = readline.lines();
    for await (const line of move(readlineLines)) {
        stdout().write(line + "\n");
    }
    readline.close();
    readlineOutHandle.close();

    const promisedOut = new PassThrough();
    const promisedOutHandle = copy(promisedOut);
    const promised = createPromised(new ChunkedSource(), move(promisedOut));
    stdout().write("promises\n");
    let promisedLines = promised.lines();
    for await (const line of move(promisedLines)) {
        stdout().write(line + "\n");
    }
    promised.close();
    promisedOutHandle.close();
}
