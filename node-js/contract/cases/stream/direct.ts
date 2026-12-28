import { Atomic } from "lang:threads";
import { ReadableSource, WritableSink, pipeline } from "node:stream";
import { pipeline as viaPromises } from "node:stream/promises";
import { stdout } from "node:process";

class Source implements ReadableSource {
    private readonly sent: Atomic<boolean>;

    constructor() {
        this.sent = new Atomic<boolean>(false);
    }

    async read(): Task<uint8[] | null> {
        if (this.sent.load()) return null;
        this.sent.store(true);
        const data: uint8[] = [65];
        return move(data);
    }

    close(): void { stdout().write("source closed\n"); }
}

class Sink implements WritableSink {
    private readonly fail: boolean;

    constructor(fail: boolean) { this.fail = fail; }

    async write(data: owned<uint8[]>): Task<void> {
        if (this.fail) throw new Error("write failed");
        if (data.count !== 1 || data[0] !== 65) throw new Error("payload");
        stdout().write("write\n");
    }

    async end(): Task<void> { stdout().write("end\n"); }

    close(): void { stdout().write("sink closed\n"); }
}

export async function main(): Task<void> {
    await pipeline(new Source(), new Sink(false));
    try { await viaPromises(new Source(), new Sink(true)); }
    catch (error) { stdout().write(error.message + "\n"); }
}
