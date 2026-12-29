import { startsWith } from "common:text";
import { compose, PassThrough, StreamStage, Transform } from "node:stream";
import { stdout } from "node:process";

async function fail(data: owned<uint8[]>): Task<uint8[]> {
    throw new Error("middle failed");
}

function pending(): Task<uint8[] | null> {
    const stream = compose(new PassThrough(), new PassThrough());
    return stream.read();
}

export async function main(): Task<void> {
    const duplex = compose(new PassThrough(), new Transform(fail), new PassThrough());
    const read = duplex.read();
    const join = duplex.finished();
    try { await duplex.write("A"); } catch {}
    try { const value = await move(read); } catch (error) { stdout().write(error.message + "\n"); }
    try { await move(join); } catch (error) { stdout().write(error.message + "\n"); }
    try { duplex.close(); } catch {}
    const idle = compose(new PassThrough(), new PassThrough());
    const task = idle.read();
    idle.close();
    idle.close();
    try { const value = await move(task); } catch (error) {
        if (!error.message.startsWith("ERR_STREAM_PREMATURE_CLOSE")) throw move(error);
        stdout().write("closed\n");
    }
    try { const value = await pending(); } catch (error) {
        if (!error.message.startsWith("ERR_STREAM_PREMATURE_CLOSE")) throw move(error);
        stdout().write("released\n");
    }
}
