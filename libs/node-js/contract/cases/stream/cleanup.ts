import { compose, ReadableSource, WritableSink, StreamStage, pipeline, Duplex, Readable, Writable } from "node:stream";
import { stdout } from "node:process";

class Empty implements ReadableSource {
    async read(): Task<uint8[] | null> { return null; }
    close(): void { stdout().write("source\n"); }
}

class Reject implements WritableSink {
    async write(data: owned<uint8[]>): Task<void> { throw new Error("unexpected data"); }
    async end(): Task<void> {}
    close(): void {
        stdout().write("sink\n");
        throw new Error("failed to close sink");
    }
}

class Stage implements StreamStage {
    async read(): Task<uint8[] | null> { return null; }
    async write(data: owned<uint8[]>): Task<void> { throw new Error("unexpected stage data"); }
    async end(): Task<void> {}
    close(): void {
        stdout().write("stage\n");
        throw new Error("failed to close stage");
    }
}

class FailingSource implements ReadableSource {
    async read(): Task<uint8[] | null> { return null; }
    close(): void { throw new Error("failed to close source"); }
}

class Fallible implements StreamStage {
    private readonly fail: boolean;
    constructor(fail: boolean) { this.fail = fail; }
    async read(): Task<uint8[] | null> { return null; }
    async write(data: owned<uint8[]>): Task<void> { if (this.fail) throw new Error("compose write"); }
    async end(): Task<void> { if (this.fail) throw new Error("compose end"); }
    close(): void {}
}

async function composed(): Task<void> {
    const first = compose(new Fallible(true));
    try { await first.write("x"); throw new Error("ignored composition write"); }
    catch (error) { if (error.message !== "compose write") throw move(error); }
    const second = compose(new Fallible(true));
    try { await second.end(); throw new Error("ignored composition end"); }
    catch (error) { if (error.message !== "compose end") throw move(error); }
    const early = compose(new Fallible(false));
    if ((await early.read()) !== null) throw new Error("expected early EOF");
    await early.end();
    await early.finished();
    early.close();
}

export async function main(): Task<void> {
    await composed();
    let failures: uint32 = 0;
    try { await pipeline(new Empty(), new Stage(), new Reject()); }
    catch (error) { if (error.message === "failed to close stage") failures += 1; }
    const duplex = new Duplex(new FailingSource(), new Reject());
    try { duplex.close(); }
    catch (error) { if (error.message === "failed to close source") failures += 1; }
    if (!duplex.isClosed() || failures !== 2) throw new Error("cleanup order");
    duplex.close();
    { const last = new Readable(new FailingSource()); }
    { const last = new Writable(new Reject()); }
    stdout().write("cleanup ok\n");
}
