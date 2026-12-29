import { startsWith } from "common:text";
import { AsyncSequence } from "lang:sequences";
import { Readable, ReadableSource } from "node:stream";
import { text } from "node:stream/consumers";
import { setImmediate as turn } from "node:timers/promises";
import { stdout } from "node:process";

async function* chunks(): AsyncSequence<uint8[]> {
    await turn();
    const first: uint8[] = [65];
    yield move(first);
    const last: uint8[] = [];
    yield move(last);
}

async function* failure(): AsyncSequence<uint8[]> {
    yield [49];
    throw new Error("iterator failed");
}

class InFlight implements ReadableSource {
    async read(): Task<uint8[] | null> {
        await turn();
        return [65];
    }
    close(): void {}
}

export async function main(): Task<void> {
    const late = new Readable(new InFlight());
    const pending = late.read();
    late.close();
    try { await move(pending); throw new Error("late delivery"); }
    catch (error) { if (!error.message.startsWith("ERR_STREAM_PREMATURE_CLOSE:")) throw move(error); }
    const source = Readable.from(chunks());
    const next = source.read();
    try { await source.read(); throw new Error("accepted concurrent read"); }
    catch (error) { if (!error.message.startsWith("ERR_STREAM_BUSY:")) throw move(error); }
    const chunk = await move(next);
    if (chunk === null || chunk[0] !== 65) throw new Error("lost first");
    const empty = await source.read();
    if (empty === null || empty.len() !== 0) throw new Error("empty chunk");
    if ((await source.read()) !== null || (await source.read()) !== null) throw new Error("EOF");
    await source.finished();
    source.close();

    const other = Readable.from(chunks());
    const active = other.read();
    other.close();
    try { await move(active); throw new Error("pending read succeeded"); }
    catch (error) { if (!error.message.startsWith("ERR_STREAM_PREMATURE_CLOSE:")) throw move(error); }
    try { await other.read(); throw new Error("closed read succeeded"); }
    catch (error) { if (!error.message.startsWith("ERR_STREAM_DESTROYED:")) throw move(error); }

    const broken = Readable.from(failure());
    if ((await broken.read()) === null) throw new Error("lost first chunk");
    try { await broken.read(); throw new Error("failure ignored"); }
    catch (error) { if (error.message !== "iterator failed") throw move(error); }
    try { await broken.read(); throw new Error("failure forgotten"); }
    catch (error) { if (error.message !== "iterator failed") throw move(error); }
    const incomplete: uint8[] = [226, 130];
    if ((await text(Readable.from(move(incomplete)))) !== "�") throw new Error("decoder tail");
    stdout().write("iteration ok\n");
}
