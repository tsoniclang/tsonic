import { startsWith } from "common:text";
import { console } from "js:console";
import { ReadableStream, WritableStream, WritableStreamSink, WritableStreamDefaultController, PipeToOptions } from "js:streams";
import { AbortSignal, AbortController } from "js:abort";

export async function main(): Task<void> {
    let sink = new WritableStreamSink();
    sink.write = async (data: owned<uint8[]>, controller: WritableStreamDefaultController): Task<void> => {
        if (data.len() !== 2) throw new Error("length");
        console.log("write");
    };
    sink.close = async (): Task<void> => { console.log("close"); };
    const destination = new WritableStream(move(sink));
    const bytes: uint8[] = [1, 2];
    const source = ReadableStream.from(move(bytes));
    let options = new PipeToOptions();
    options.preventClose = true;
    await source.pipeTo(destination, options);
    if (destination.locked()) throw new Error("still locked");
    await destination.close();
    const empty = new ReadableStream();
    const other = new WritableStream();
    let control = new AbortController();
    options.signal = control.signal.clone();
    const waiting = new ReadableStream();
    const target = new WritableStream();
    options.preventAbort = false;
    options.preventCancel = false;
    const saved = options.clone();
    options.preventClose = false;
    options.preventAbort = true;
    options.preventCancel = true;
    options.signal = null;
    if (!(saved.preventClose ?? false) || (saved.preventAbort ?? true) || (saved.preventCancel ?? true)) {
        throw new Error("copied pipe flags changed");
    }
    const transfer = waiting.pipeTo(target, saved);
    if (!waiting.locked() || !target.locked()) throw new Error("pipe did not start");
    control.abort("during");
    if (saved.signal === null || !saved.signal.aborted()) throw new Error("independent copied signal");
    try { await move(transfer); } catch (error) {
        if (error.message === "AbortError: during") console.log("interrupted");
    }
    if (waiting.locked() || target.locked()) throw new Error("pipe still locked");
    options.signal = AbortSignal.abort("stop");
    try { await empty.pipeTo(other, options); } catch (error) {
        if (error.message.startsWith("AbortError")) console.log("aborted");
    }
}
