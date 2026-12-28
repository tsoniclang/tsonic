import { startsWith } from "common:text";
import { Atomic } from "common:atomic";
import { Readable, ReadableSource, Writable, WritableSink, Duplex, Transform, PassThrough } from "node:stream";
import { stdout } from "node:process";

class Source implements ReadableSource {
    private readonly sent: Atomic<boolean>;
    constructor() { this.sent = new Atomic<boolean>(false); }
    async read(): Task<uint8[] | null> {
        if (this.sent.load()) return null;
        this.sent.store(true);
        const data: uint8[] = [65];
        return move(data);
    }
    close(): void { stdout().write("release source\n"); }
}

class Sink implements WritableSink {
    async write(data: owned<uint8[]>): Task<void> {
        if (data[0] !== 65) throw new Error("unexpected chunk");
    }
    async end(): Task<void> {}
    close(): void { stdout().write("release sink\n"); }
}

function takeReader(): Readable {
    const initial = new Readable(new Source());
    return initial.clone();
}

function takeWriter(): Writable {
    const initial = new Writable(new Sink());
    return initial.clone();
}

function takeDuplex(): Duplex {
    const initial = new Duplex(new Source(), new Sink());
    return initial.clone();
}

export async function main(): Task<void> {
    {
        const read = takeReader();
        const other = read.clone();
        const data = await read.read();
        if (data === null || data[0] !== 65 || !other.isDisturbed()) throw new Error("read");
        const eof = await other.read();
        if (eof !== null) throw new Error("position");
        stdout().write("read\n");
    }
    {
        const write = takeWriter();
        const other = write.clone();
        await write.write("A");
        await other.end();
        await write.end();
        try {
            await write.write("after end");
            throw new Error("late write succeeded");
        } catch (error) {
            if (!error.message.startsWith("ERR_STREAM_WRITE_AFTER_END:")) throw move(error);
        }
        await write.finished();
        stdout().write("write\n");
    }
    {
        const duplex = takeDuplex();
        const other = duplex.clone();
        const a = await duplex.read();
        const b = await other.read();
        if (a === null || b !== null) throw new Error("duplex");
        await other.end();
        await duplex.finished();
        stdout().write("duplex\n");
    }
    {
        const transform = new Transform(takeDuplex());
        const other = transform.clone();
        if (transform.isClosed()) throw new Error("duplex adapter closed");
        const a = await transform.read();
        const b = await other.read();
        if (a === null || b !== null) throw new Error("transform");
        await other.end();
        await transform.finished();
        stdout().write("transform\n");
    }
    {
        const pass = new PassThrough();
        const other = pass.clone();
        const pending = pass.write("A");
        const data = await other.read();
        if (data === null || data[0] !== 65) throw new Error("buffer");
        await move(pending);
        other.close();
        if (!pass.isClosed()) throw new Error("independent state");
        stdout().write("pass\n");
    }
}
