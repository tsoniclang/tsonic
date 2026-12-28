import { drop } from "lang:classes";
import { ReadableStream, ReadableStreamSource, ReadableStreamDefaultController, ReadableStreamReadResult, StreamStrategy, WritableStream, WritableStreamSink, TransformStream, TransformStreamTransformer } from "js:streams";
import { setImmediate } from "js:timers";
import { console } from "js:console";

class Note {
    readonly name: string;

    constructor(name: string) {
        this.name = name;
    }

    show(): void { console.log("called " + this.name); }

    @drop
    release(this: mut<Note>): void {
        try { console.log("released " + this.name); } catch {}
    }
}

function pendingRead(): Task<ReadableStreamReadResult> {
    let source = new ReadableStreamSource();
    source.start = move(async (controller: ReadableStreamDefaultController): Task<void> => {
        const later = controller.clone();
        setImmediate(move((): void => {
            later.enqueue([42]);
            later.close();
        }));
    });
    const stream = new ReadableStream(move(source));
    const reader = stream.getReader();
    return reader.read();
}

export async function main(): Task<void> {
    const result = await pendingRead();
    if (result.done || result.value === null || result.value[0] !== 42) throw new Error("read did not retain its source");

    let source = new ReadableStreamSource();
    const pull = new Note("unused pull");
    source.pull = move(async (controller: ReadableStreamDefaultController): Task<void> => { pull.show(); });
    const readable = new ReadableStream(move(source), new StreamStrategy(0));
    await readable.cancel("done");

    let sink = new WritableStreamSink();
    const close = new Note("close");
    sink.close = move(async (): Task<void> => { close.show(); });
    const writable = new WritableStream(move(sink));
    await writable.close();

    let transformer = new TransformStreamTransformer();
    const flush = new Note("flush");
    transformer.flush = move(async (): Task<void> => { flush.show(); });
    const transform = new TransformStream(move(transformer));
    await transform.writable().close();
}
