import { Atomic } from "common:atomic";
import { createInterface as createReadline } from "node:readline";
import { PassThrough, ReadableSource } from "node:stream";
import { stdout } from "node:process";

class SplitChunkedSource implements ReadableSource {
    private readonly step: Atomic<uint32>;

    constructor() {
        this.step = new Atomic<uint32>(0);
    }

    async read(): Task<uint8[] | null> {
        const current = this.step.load();
        this.step.store(current + 1);
        if (current === 0) {
            const data: uint8[] = [99, 97, 102, 195];
            return move(data);
        }
        if (current === 1) {
            const data: uint8[] = [169, 13];
            return move(data);
        }
        if (current === 2) {
            const data: uint8[] = [10, 10, 108, 111, 110, 101, 13];
            return move(data);
        }
        if (current === 3) {
            const data: uint8[] = [101, 110, 100, 240, 159, 142, 181];
            return move(data);
        }
        return null;
    }

    close(): void {}
}

export async function main(): Task<void> {
    const out = new PassThrough();
    const outHandle = out.clone();
    const readline = createReadline(new SplitChunkedSource(), move(out));
    const expected: string[] = ["café", "", "lone", "end🎵"];
    let index: uint32 = 0;
    let lines = readline.lines();
    for await (const line of move(lines)) {
        if (index >= expected.len()) {
            throw new Error("unexpected readline line");
        }
        if (line !== expected[index]) {
            throw new Error("readline line mismatch");
        }
        index = index + 1;
    }
    if (index !== expected.len()) {
        throw new Error("missing readline line");
    }
    readline.close();
    outHandle.close();
    stdout().write("split ok\n");
}
