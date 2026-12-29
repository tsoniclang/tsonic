import { contains, startsWith } from "common:text";
import { Atomic } from "common:atomic";
import { Rc } from "common:rc";
import { console } from "js:console";
import { PipeToOptions, ReadableStream, ReadableStreamDefaultController, ReadableStreamDefaultReader, ReadableStreamReadResult, ReadableStreamSource, StreamStrategy, TransformStream, TransformStreamDefaultController, TransformStreamTransformer, WritableStream, WritableStreamDefaultController, WritableStreamDefaultWriter, WritableStreamSink } from "js:streams";

function assertChunk(result: ReadableStreamReadResult, size: uint32, first: uint8): void {
    if (result.done) throw new Error("unexpected done");
    if (result.value === null) throw new Error("null chunk");
    if (result.value.len() !== size) throw new Error("bad chunk size");
    for (let i: uint32 = 0; i < size; i += 1) {
        if (uint32(result.value[i]) !== uint32(first) + i) throw new Error("bad chunk data");
    }
}

function assertEnd(result: ReadableStreamReadResult): void {
    if (!result.done) throw new Error("expected done");
    if (result.value !== null) throw new Error("expected null value");
}

async function expectReadReject(reader: ReadableStreamDefaultReader): Task<void> {
    let rejected = false;
    try { await reader.read(); } catch (error) { rejected = true; }
    if (!rejected) throw new Error("read resolved");
}

async function expectClosedReject(reader: ReadableStreamDefaultReader): Task<void> {
    let rejected = false;
    try { await reader.closed(); } catch (error) { rejected = true; }
    if (!rejected) throw new Error("closed resolved");
}

async function expectWriteReject(writer: WritableStreamDefaultWriter, chunk: owned<uint8[]>): Task<void> {
    let rejected = false;
    try { await writer.write(move(chunk)); } catch (error) { rejected = true; }
    if (!rejected) throw new Error("write resolved");
}

async function pipe(): Task<void> {
    try {
        new StreamStrategy(-1);
        throw new Error("negative strategy accepted");
    } catch (error) {
        if (!error.message.startsWith("ERR_INVALID_ARG_VALUE:")) throw move(error);
    }
    const strategy = new StreamStrategy(4);
    if (strategy.highWaterMark !== 4) throw new Error("strategy hwm");

    let pipeSink = new WritableStreamSink();
    const writes = new Rc<Atomic<uint32>>(new Atomic<uint32>(0));
    const markWrites = writes.clone();
    pipeSink.write = move(async (chunk: owned<uint8[]>, controller: WritableStreamDefaultController): Task<void> => {
        if (chunk.len() !== 2 || chunk[0] !== 1 || chunk[1] !== 2) throw new Error("pipe write");
        if (controller.signal().aborted()) throw new Error("pipe signal");
        markWrites.value.store(markWrites.value.load() + 1);
    });
    const ended = new Rc<Atomic<boolean>>(new Atomic<boolean>(false));
    const markEnded = ended.clone();
    pipeSink.close = move(async (): Task<void> => { markEnded.value.store(true); });
    const pipeDest = new WritableStream(move(pipeSink), strategy);
    let opts = new PipeToOptions();
    opts.preventClose = true;
    opts.preventAbort = true;
    opts.preventCancel = true;
    if ((opts.preventAbort ?? false) !== true) throw new Error("preventAbort");
    if ((opts.preventCancel ?? false) !== true) throw new Error("preventCancel");
    const pipeBytes: uint8[] = [1, 2];
    const pipeSrc = ReadableStream.from(move(pipeBytes));
    await pipeSrc.pipeTo(pipeDest, opts);
    if (pipeDest.locked()) throw new Error("pipe locked");
    const pipeWriter = pipeDest.getWriter();
    try {
        const extra = pipeDest.getWriter();
        throw new Error("second writer");
    } catch (error) {
        if (!error.message.startsWith("ERR_STREAM_LOCKED:")) throw move(error);
    }
    const extraBytes: uint8[] = [1, 2];
    await pipeWriter.write(move(extraBytes));
    await pipeWriter.close();
    await pipeWriter.closed();
    if (writes.value.load() !== 2) throw new Error("writes count");
    if (!ended.value.load()) throw new Error("pipe did not close");
    pipeWriter.releaseLock();
}

async function stopPropagation(preserve: boolean): Task<void> {
    let options = new PipeToOptions();
    options.preventAbort = preserve;
    options.preventCancel = preserve;
    const aborted = new Rc<Atomic<boolean>>(new Atomic<boolean>(false));
    const markAbort = aborted.clone();
    let sink = new WritableStreamSink();
    sink.abort = move(async (reason: string): Task<void> => {
        markAbort.value.store(reason.contains("source failure"));
    });
    let failRead = new ReadableStreamSource();
    failRead.start = async (controller: ReadableStreamDefaultController): Task<void> => {
        controller.error("source failure");
    };
    const broken = new ReadableStream(move(failRead));
    const target = new WritableStream(move(sink));
    try {
        await broken.pipeTo(target, options);
        throw new Error("failed source accepted");
    } catch (error) {
        if (!error.message.contains("source failure")) throw move(error);
    }
    if (aborted.value.load() === preserve || target.locked()) throw new Error("preventAbort");
    if (preserve) await target.close();

    const cancelled = new Rc<Atomic<boolean>>(new Atomic<boolean>(false));
    const markCancel = cancelled.clone();
    let source = new ReadableStreamSource();
    source.start = async (controller: ReadableStreamDefaultController): Task<void> => {
        controller.enqueue([1]);
    };
    source.cancel = move(async (reason: string): Task<void> => {
        markCancel.value.store(reason.contains("sink failure"));
    });
    let failWrite = new WritableStreamSink();
    failWrite.write = async (bytes: owned<uint8[]>, controller: WritableStreamDefaultController): Task<void> => {
        throw new Error("sink failure");
    };
    const readable = new ReadableStream(move(source));
    const writer = new WritableStream(move(failWrite));
    try {
        await readable.pipeTo(writer, options);
        throw new Error("failed sink accepted");
    } catch (error) {
        if (!error.message.contains("sink failure")) throw move(error);
    }
    if (cancelled.value.load() === preserve || readable.locked()) throw new Error("preventCancel");
    if (preserve) await readable.cancel("cleanup");
}

async function readers(): Task<void> {
    const seedBytes: uint8[] = [5, 6];
    const seed = ReadableStream.from(move(seedBytes));
    const seq = seed.values();
    const seqStream = ReadableStream.from(move(seq));
    const seqReader = seqStream.getReader();
    const seqFirst = await seqReader.read();
    assertChunk(seqFirst, 2, 5);
    const seqLast = await seqReader.read();
    assertEnd(seqLast);
    await seqReader.closed();
    seqReader.releaseLock();

    let startSource = new ReadableStreamSource();
    startSource.start = async (controller: ReadableStreamDefaultController): Task<void> => {
        const size = controller.desiredSize();
        if ((size ?? -1) !== 1) throw new Error("readable desiredSize");
        const chunk: uint8[] = [7, 8];
        controller.enqueue(move(chunk));
        controller.close();
    };
    const started = new ReadableStream(move(startSource));
    const startedReader = started.getReader();
    if (!started.locked()) throw new Error("not locked");
    const startedFirst = await startedReader.read();
    assertChunk(startedFirst, 2, 7);
    const startedLast = await startedReader.read();
    assertEnd(startedLast);
    await startedReader.closed();
    startedReader.releaseLock();
    if (started.locked()) throw new Error("still locked");

    let stratSource = new ReadableStreamSource();
    stratSource.start = async (controller: ReadableStreamDefaultController): Task<void> => {
        const chunk: uint8[] = [9];
        controller.enqueue(move(chunk));
        controller.close();
    };
    const stratStream = new ReadableStream(move(stratSource), new StreamStrategy(2));
    const stratReader = stratStream.getReader();
    const stratFirst = await stratReader.read();
    assertChunk(stratFirst, 1, 9);
    const stratLast = await stratReader.read();
    assertEnd(stratLast);
    await stratReader.closed();
    stratReader.releaseLock();
}

async function cancel(): Task<void> {
    let cancelSource = new ReadableStreamSource();
    const cancelled = new Rc<Atomic<uint32>>(new Atomic<uint32>(0));
    const markCancelled = cancelled.clone();
    cancelSource.cancel = move(async (reason: string): Task<void> => {
        if (reason !== "stop-stream") throw new Error("cancel reason");
        markCancelled.value.store(markCancelled.value.load() + 1);
    });
    const cancellable = new ReadableStream(move(cancelSource));
    await cancellable.cancel("stop-stream");
    if (cancelled.value.load() !== 1) throw new Error("cancelled count");
    if (cancellable.locked()) throw new Error("cancel locked");

    let rcSource = new ReadableStreamSource();
    const readerCancelled = new Rc<Atomic<uint32>>(new Atomic<uint32>(0));
    const markReadercancelled = readerCancelled.clone();
    rcSource.cancel = move(async (reason: string): Task<void> => {
        if (reason !== "reader-stop") throw new Error("reader cancel reason");
        markReadercancelled.value.store(markReadercancelled.value.load() + 1);
    });
    const rcStream = new ReadableStream(move(rcSource));
    const rcReader = rcStream.getReader();
    await rcReader.cancel("reader-stop");
    if (readerCancelled.value.load() !== 1) throw new Error("readerCancelled count");
    await rcReader.closed();
    rcReader.releaseLock();

    let errorSource = new ReadableStreamSource();
    errorSource.start = async (controller: ReadableStreamDefaultController): Task<void> => {
        const size = controller.desiredSize();
        if (size !== null && size < 0) throw new Error("error desiredSize");
        controller.error("read-boom");
    };
    const errored = new ReadableStream(move(errorSource));
    const errorReader = errored.getReader();
    await expectReadReject(errorReader);
    await expectClosedReject(errorReader);
    errorReader.releaseLock();

    const resultBytes: uint8[] = [11];
    const constructed = new ReadableStreamReadResult(false, move(resultBytes));
    if (constructed.done) throw new Error("constructed done");
    if (constructed.value === null) throw new Error("constructed null");
    if (constructed.value.len() !== 1 || constructed.value[0] !== 11) throw new Error("constructed value");
    const constructedEnd = new ReadableStreamReadResult(true, null);
    if (!constructedEnd.done || constructedEnd.value !== null) throw new Error("constructed end");
}

async function abort(): Task<void> {
    let abortSink = new WritableStreamSink();
    const aborted = new Rc<Atomic<uint32>>(new Atomic<uint32>(0));
    const markAborted = aborted.clone();
    abortSink.abort = move(async (reason: string): Task<void> => {
        if (reason !== "stream-abort") throw new Error("stream abort reason");
        markAborted.value.store(markAborted.value.load() + 1);
    });
    const abortStream = new WritableStream(move(abortSink));
    await abortStream.abort("stream-abort");
    if (aborted.value.load() !== 1) throw new Error("aborted count");
    if (abortStream.locked()) throw new Error("abort locked");

    let closeSink = new WritableStreamSink();
    const ended = new Rc<Atomic<boolean>>(new Atomic<boolean>(false));
    const markEnded = ended.clone();
    closeSink.close = move(async (): Task<void> => { markEnded.value.store(true); });
    const closeStream = new WritableStream(move(closeSink));
    await closeStream.close();
    if (!ended.value.load()) throw new Error("sink did not close");

    const emptyWritable = new WritableStream();
    if (emptyWritable.locked()) throw new Error("empty writable locked");
    await emptyWritable.close();

    let writerSink = new WritableStreamSink();
    const writerAborted = new Rc<Atomic<uint32>>(new Atomic<uint32>(0));
    const markWriteraborted = writerAborted.clone();
    writerSink.abort = move(async (reason: string): Task<void> => {
        if (reason !== "writer-abort") throw new Error("writer abort reason");
        markWriteraborted.value.store(markWriteraborted.value.load() + 1);
    });
    const writerStream = new WritableStream(move(writerSink), new StreamStrategy(3));
    const abortWriter = writerStream.getWriter();
    const writerSize = abortWriter.desiredSize();
    if (writerSize === null) throw new Error("writer size null");
    if (writerSize !== 3) throw new Error("writer size");
    await abortWriter.ready();
    await abortWriter.abort("writer-abort");
    if (writerAborted.value.load() !== 1) throw new Error("writerAborted count");
    let abortClosed = false;
    try { await abortWriter.closed(); } catch (error) { abortClosed = true; }
    if (!abortClosed) throw new Error("writer closed resolved");
    if (abortWriter.desiredSize() !== null) throw new Error("errored writer has capacity");
    abortWriter.releaseLock();
}

async function error(): Task<void> {
    let wErrSink = new WritableStreamSink();
    wErrSink.write = async (chunk: owned<uint8[]>, controller: WritableStreamDefaultController): Task<void> => {
        if (chunk.len() !== 1) throw new Error("werr count");
        controller.error("write-boom");
    };
    const wErrStream = new WritableStream(move(wErrSink));
    const wErrWriter = wErrStream.getWriter();
    const wErrBytes: uint8[] = [12];
    await wErrWriter.write(move(wErrBytes));
    await expectWriteReject(wErrWriter, [13]);
    let wErrClosed = false;
    try { await wErrWriter.closed(); } catch (error) { wErrClosed = true; }
    if (!wErrClosed) throw new Error("werr closed resolved");
    wErrWriter.releaseLock();
}

async function transformChunks(): Task<void> {
    let transformer = new TransformStreamTransformer();
    const started = new Rc<Atomic<uint32>>(new Atomic<uint32>(0));
    const markStarted = started.clone();
    transformer.start = move(async (controller: TransformStreamDefaultController): Task<void> => {
        const size = controller.desiredSize();
        if ((size ?? -1) !== 8) throw new Error("transform start size");
        markStarted.value.store(markStarted.value.load() + 1);
    });
    transformer.transform = async (chunk: owned<uint8[]>, controller: TransformStreamDefaultController): Task<void> => {
        if (chunk.len() !== 2 || chunk[0] !== 1 || chunk[1] !== 2) throw new Error("transform chunk");
        const size = controller.desiredSize();
        if ((size ?? -1) !== 8) throw new Error("transform size");
        controller.enqueue(move(chunk));
    };
    transformer.flush = async (controller: TransformStreamDefaultController): Task<void> => {
        const size = controller.desiredSize();
        if ((size ?? -1) !== 7) throw new Error("flush size");
        const tail: uint8[] = [19];
        controller.enqueue(move(tail));
    };
    const transform = new TransformStream(move(transformer), new StreamStrategy(8), new StreamStrategy(8));
    const transformWritable = transform.writable();
    const transformReadable = transform.readable();
    const transformInput: uint8[] = [1, 2];
    await ReadableStream.from(move(transformInput)).pipeTo(transformWritable);
    if (started.value.load() !== 1) throw new Error("started count");
    const transformReader = transformReadable.getReader();
    const transformed = await transformReader.read();
    assertChunk(transformed, 2, 1);
    const flushed = await transformReader.read();
    assertChunk(flushed, 1, 19);
    const transformEnd = await transformReader.read();
    assertEnd(transformEnd);
    await transformReader.closed();
    transformReader.releaseLock();
}

async function terminate(): Task<void> {
    let termTransformer = new TransformStreamTransformer();
    termTransformer.start = async (controller: TransformStreamDefaultController): Task<void> => {
        const size = controller.desiredSize();
        if (size !== null && size < 0) throw new Error("term size");
        controller.terminate();
    };
    const termTransform = new TransformStream(move(termTransformer));
    const termWritable = termTransform.writable();
    const termReadable = termTransform.readable();
    if (termWritable.locked() || termReadable.locked()) throw new Error("term locked");
    const termReader = termReadable.getReader();
    const termEnd = await termReader.read();
    assertEnd(termEnd);
    await termReader.closed();
    termReader.releaseLock();

    let te = new TransformStreamTransformer();
    te.transform = async (chunk: owned<uint8[]>, controller: TransformStreamDefaultController): Task<void> => {
        if (chunk.len() !== 1) throw new Error("te count");
        controller.error("transform-boom");
    };
    const tse = new TransformStream(move(te), new StreamStrategy(1), new StreamStrategy(1));
    const twe = tse.writable();
    const tre = tse.readable();
    const twew = twe.getWriter();
    const teBytes: uint8[] = [15];
    await twew.write(move(teBytes));
    await expectWriteReject(twew, [16]);
    twew.releaseLock();
    const treReader = tre.getReader();
    await expectReadReject(treReader);
    await expectClosedReject(treReader);
    treReader.releaseLock();
}

async function through(): Task<void> {
    let ptf = new TransformStreamTransformer();
    ptf.transform = async (chunk: owned<uint8[]>, controller: TransformStreamDefaultController): Task<void> => {
        if (chunk.len() !== 2) throw new Error("pt count");
        controller.enqueue(move(chunk));
    };
    const ptInput: uint8[] = [17, 18];
    const ptOut = ReadableStream.from(move(ptInput)).pipeThrough(new TransformStream(move(ptf)));
    const ptReader = ptOut.getReader();
    const ptChunk = await ptReader.read();
    assertChunk(ptChunk, 2, 17);
    const ptEnd = await ptReader.read();
    assertEnd(ptEnd);
    await ptReader.closed();
    ptReader.releaseLock();
}

function checkWritableStreamLock(): void {
    const stream = new WritableStream();
    const streamCopy = stream.clone();
    const writer = stream.getWriter();
    if (!stream.locked()) throw new Error("stream not locked");
    if (!streamCopy.locked()) throw new Error("stream copy not locked");
    const writerCopy = writer.clone();
    writerCopy.releaseLock();
    if (stream.locked()) throw new Error("stream still locked");
    if (streamCopy.locked()) throw new Error("stream copy still locked");
}

export async function main(): Task<void> {
    checkWritableStreamLock();
    await pipe();
    await stopPropagation(true);
    await stopPropagation(false);
    await readers();
    await cancel();
    await abort();
    await error();
    await transformChunks();
    await terminate();
    await through();
    console.log("streams controllers ok");
}
