import { startsWith } from "common:text";
import { Writable, WritableSink, Transform } from "node:stream";
import { setImmediate as turn } from "node:timers/promises";
import { stdout } from "node:process";

class Delayed implements WritableSink {
    async write(data: owned<uint8[]>): Task<void> {
        await turn();
        if (data.len() !== 1) throw new Error("bad chunk");
        if (data[0] === 88) throw new Error("sink failed");
        stdout().write("data\n");
    }

    async end(): Task<void> {
        await turn();
        stdout().write("end\n");
    }

    close(): void {}
}

async function failing(pending: owned<Task<void>>, expected: string): Task<void> {
    try { await move(pending); }
    catch (error) {
        if (!error.message.startsWith(expected)) throw move(error);
        return;
    }
    throw new Error("expected " + expected);
}

async function reject(data: owned<uint8[]>): Task<uint8[]> {
    throw new Error("transform failed");
}

async function failures(): Task<void> {
    const writer = new Writable(new Delayed());
    const first = writer.write("X");
    const last = writer.write("B");
    const end = writer.end();
    const second = writer.end();
    await failing(move(first), "sink failed");
    await failing(move(last), "sink failed");
    await failing(move(end), "sink failed");
    await failing(move(second), "sink failed");
    await failing(writer.finished(), "sink failed");
    await failing(writer.end(), "sink failed");

    const broken = new Transform((data: owned<uint8[]>): Task<uint8[]> => reject(move(data)));
    await failing(broken.write("X"), "transform failed");
    try { await broken.read(); throw new Error("read after failed transform"); }
    catch (error) { if (error.message !== "transform failed") throw move(error); }
}

export async function main(): Task<void> {
    const writer = new Writable(new Delayed());
    const first = writer.write("A");
    const second = writer.write("C");
    const end = writer.end();
    const joined = writer.end();
    const finished = writer.finished();
    if (!writer.writableEnded()) throw new Error("end requested");
    await move(first);
    await move(second);
    await move(end);
    await move(joined);
    await move(finished);
    await failures();
    stdout().write("waiters ok\n");
}
