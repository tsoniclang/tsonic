import { Atomic } from "common:atomic";
import { Rc } from "common:rc";
import { createInterface, ReadLineOptions } from "node:readline";
import { ReadableSource } from "node:stream";
import { setImmediate as turn } from "node:timers/promises";
import { stdout } from "node:process";

class PressureSource implements ReadableSource {
    private readonly reads: Rc<Atomic<uint32>>;

    constructor(reads: Rc<Atomic<uint32>>) {
        this.reads = reads.clone();
    }

    async read(): Task<uint8[] | null> {
        const current = this.reads.value.load();
        this.reads.value.store(current + 1);
        if (current >= 1024) return null;
        const data: uint8[] = [
            97, 108, 112, 104, 97, 10,
            98, 101, 116, 97, 10,
            103, 97, 109, 109, 97, 10,
            100, 101, 108, 116, 97, 10
        ];
        return move(data);
    }

    close(): void {}
}

async function check(stop: boolean): Task<void> {
    const reads = new Rc<Atomic<uint32>>(new Atomic<uint32>(0));
    const reader = createInterface(new ReadLineOptions(new PressureSource(reads)));
    const expected: string[] = ["alpha", "beta", "gamma", "delta"];
    let count: uint32 = 0;
    for await (const line of reader.lines()) {
        if (line !== expected[count % 4]) throw new Error("line order");
        count += 1;
        if (stop) {
            await turn();
            if (count === 10) break;
        }
    }
    reader.close();
    if (stop) {
        // Ten lines taken plus 1,024 queued can need 259 reads of four lines.
        if (count !== 10 || reads.value.load() > 259) throw new Error("read ahead");
    } else if (count !== 4096 || reads.value.load() !== 1025) {
        throw new Error("incomplete input after resume");
    }
}

export async function main(): Task<void> {
    await check(true);
    await check(false);
    stdout().write("pressure ok\n");
}
