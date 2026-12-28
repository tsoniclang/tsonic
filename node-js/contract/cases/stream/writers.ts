import { startsWith } from "common:text";
import { Writable, WritableSink } from "node:stream";
import { stdout } from "node:process";

class Sink implements WritableSink {
    async write(data: owned<uint8[]>): Task<void> {
        throw new Error("unexpected write");
    }

    async end(): Task<void> {}

    close(): void {}
}

export async function main(): Task<void> {
    const first = new Writable(new Sink());
    first.close();
    first.close();
    if (!first.isClosed()) throw new Error("isClosed");

    let failures: uint32 = 0;
    try { await first.write("one"); }
    catch (error) { if (error.message.startsWith("ERR_STREAM_DESTROYED:")) failures += 1; }
    try { await first.end(); }
    catch (error) { if (error.message.startsWith("ERR_STREAM_DESTROYED:")) failures += 1; }
    try { await first.finished(); }
    catch (error) { if (error.message.startsWith("ERR_STREAM_PREMATURE_CLOSE:")) failures += 1; }
    if (failures !== 3) throw new Error("operations after premature close");

    const second = new Writable(new Sink());
    await second.end();
    await second.end();
    if (!second.writableEnded()) throw new Error("writableEnded");

    try { await second.write("two"); }
    catch (error) { if (error.message.startsWith("ERR_STREAM_WRITE_AFTER_END:")) failures += 1; }
    if (failures !== 4) throw new Error("write after end");
    second.close();
    try { await second.end(); }
    catch (error) { if (error.message.startsWith("ERR_STREAM_DESTROYED:")) failures += 1; }
    if (failures !== 5) throw new Error("end after close");
    stdout().write("writable-status ok\n");
}
