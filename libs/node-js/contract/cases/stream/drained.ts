import { startsWith } from "common:text";
import { PassThrough } from "node:stream";
import { stdout } from "node:process";

export async function main(): Task<void> {
    const empty = new PassThrough();
    const done = empty.finished();
    await empty.end();
    await move(done);
    empty.close();
    if ((await empty.read()) !== null) throw new Error("read after close");

    const waiting = new PassThrough();
    const pending = waiting.read();
    await waiting.end();
    waiting.close();
    if ((await move(pending)) !== null) throw new Error("read at close");
    await waiting.finished();

    const after = new PassThrough();
    const last = after.read();
    await after.end();
    if ((await move(last)) !== null) throw new Error("expected EOF");
    after.close();
    await after.finished();

    const pass = new PassThrough();
    const bytes: uint8[] = [];
    await pass.write(move(bytes));
    await pass.end();
    const drained = pass.finished();
    const item = await pass.read();
    if (item === null || item.len() !== 0) throw new Error("empty chunk");
    await move(drained);
    pass.close();
    if ((await pass.read()) !== null) throw new Error("extra output");

    const discarded = new PassThrough();
    await discarded.write("held");
    await discarded.end();
    const unfinished = discarded.finished();
    discarded.close();
    try { await move(unfinished); throw new Error("discarded data"); }
    catch (error) {
        if (!error.message.startsWith("ERR_STREAM_PREMATURE_CLOSE:")) throw move(error);
    }
    stdout().write("drained\n");
}
