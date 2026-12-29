import {
    CompressionStream,
    DecompressionStream,
    PipeToOptions,
    ReadableStream,
    ReadableStreamDefaultController,
    ReadableStreamDefaultReader,
    ReadableStreamReadResult,
    ReadableStreamSource,
    StreamStrategy,
    TransformStream,
    TransformStreamDefaultController,
    TransformStreamTransformer,
    WritableStream,
    WritableStreamDefaultController,
    WritableStreamDefaultWriter,
    WritableStreamSink,
} from "js:streams";

export function main(): void {
    const stream = new ReadableStream();
    if (stream.locked()) {
        throw new Error("locked");
    }
}

// The checker validates these calls without executing host operations.

function observe<T>(value: T): void {}

function checkCompressionStreamConstruction(format: string): void {
    new CompressionStream(format);
}
function checkCompressionStreamReadable(subject: CompressionStream): void {
    subject.readable();
}
function checkCompressionStreamWritable(subject: CompressionStream): void {
    subject.writable();
}
function checkDecompressionStreamConstruction(format: string): void {
    new DecompressionStream(format);
}
function checkDecompressionStreamReadable(subject: DecompressionStream): void {
    subject.readable();
}
function checkDecompressionStreamWritable(subject: DecompressionStream): void {
    subject.writable();
}

function checkPipeToOptionsFields(subject: PipeToOptions): void {
    observe(subject.preventClose);
    observe(subject.preventAbort);
    observe(subject.preventCancel);
    observe(subject.signal);
}

function checkPipeToOptionsConstruction(): void {
    new PipeToOptions();
}
function checkReadableStreamConstruction(): void {
    new ReadableStream();
}
function checkReadableStreamFrom(data: owned<uint8[]>): void {
    ReadableStream.from(move(data));
}
function checkReadableStreamValues(subject: ReadableStream): void {
    subject.values();
}
function checkReadableStreamGetReader(subject: ReadableStream): void {
    subject.getReader();
}
function checkReadableStreamLocked(subject: ReadableStream): void {
    subject.locked();
}
function checkReadableStreamCancel(subject: ReadableStream, reason: string): void {
    subject.cancel(reason);
}

function checkReadableStreamPipeTo(subject: ReadableStream, destination: WritableStream): void {
    subject.pipeTo(destination);
}

function checkReadableStreamPipeThrough(subject: ReadableStream, transform: TransformStream): void {
    subject.pipeThrough(transform);
}

function checkReadableStreamTee(subject: ReadableStream): void {
    subject.tee();
}

function checkReadableStreamDefaultControllerEnqueue(
    subject: ReadableStreamDefaultController,
    chunk: owned<uint8[]>,
): void {
    subject.enqueue(move(chunk));
}

function checkReadableStreamDefaultControllerClose(subject: ReadableStreamDefaultController): void {
    subject.close();
}

function checkReadableStreamDefaultControllerError(subject: ReadableStreamDefaultController, message: string): void {
    subject.error(message);
}

function checkReadableStreamDefaultControllerDesiredSize(subject: ReadableStreamDefaultController): void {
    subject.desiredSize();
}

function checkReadableStreamDefaultReaderRead(subject: ReadableStreamDefaultReader): void {
    subject.read();
}

function checkReadableStreamDefaultReaderCancel(subject: ReadableStreamDefaultReader, reason: string): void {
    subject.cancel(reason);
}

function checkReadableStreamDefaultReaderReleaseLock(subject: ReadableStreamDefaultReader): void {
    subject.releaseLock();
}

function checkReadableStreamDefaultReaderClosed(subject: ReadableStreamDefaultReader): void {
    subject.closed();
}

function checkReadableStreamReadResultFields(subject: ReadableStreamReadResult): void {
    observe(subject.done);
    observe(subject.value);
}

function checkReadableStreamReadResultConstruction(done: boolean, value: owned<uint8[] | null>): void {
    new ReadableStreamReadResult(done, move(value));
}

function checkReadableStreamSourceFields(subject: ReadableStreamSource): void {
    observe(subject.start);
    observe(subject.pull);
    observe(subject.cancel);
}

function checkReadableStreamSourceConstruction(): void {
    new ReadableStreamSource();
}
function checkStreamStrategyFields(subject: StreamStrategy): void {
    observe(subject.highWaterMark);
}
function checkStreamStrategyConstruction(highWaterMark: int64): void {
    new StreamStrategy(highWaterMark);
}
function checkTransformStreamConstruction(): void {
    new TransformStream();
}
function checkTransformStreamReadable(subject: TransformStream): void {
    subject.readable();
}
function checkTransformStreamWritable(subject: TransformStream): void {
    subject.writable();
}

function checkTransformStreamDefaultControllerEnqueue(
    subject: TransformStreamDefaultController,
    chunk: owned<uint8[]>,
): void {
    subject.enqueue(move(chunk));
}

function checkTransformStreamDefaultControllerTerminate(subject: TransformStreamDefaultController): void {
    subject.terminate();
}

function checkTransformStreamDefaultControllerError(subject: TransformStreamDefaultController, message: string): void {
    subject.error(message);
}

function checkTransformStreamDefaultControllerDesiredSize(subject: TransformStreamDefaultController): void {
    subject.desiredSize();
}

function checkTransformStreamTransformerFields(subject: TransformStreamTransformer): void {
    observe(subject.start);
    observe(subject.transform);
    observe(subject.flush);
}

function checkTransformStreamTransformerConstruction(): void {
    new TransformStreamTransformer();
}
function checkWritableStreamConstruction(): void {
    new WritableStream();
}
function checkWritableStreamGetWriter(subject: WritableStream): void {
    subject.getWriter();
}
function checkWritableStreamLocked(subject: WritableStream): void {
    subject.locked();
}
function checkWritableStreamAbort(subject: WritableStream, reason: string): void {
    subject.abort(reason);
}
function checkWritableStreamClose(subject: WritableStream): void {
    subject.close();
}

function checkWritableStreamDefaultControllerError(subject: WritableStreamDefaultController, message: string): void {
    subject.error(message);
}

function checkWritableStreamDefaultControllerSignal(subject: WritableStreamDefaultController): void {
    subject.signal();
}

function checkWritableStreamDefaultWriterWrite(subject: WritableStreamDefaultWriter, chunk: owned<uint8[]>): void {
    subject.write(move(chunk));
}

function checkWritableStreamDefaultWriterClose(subject: WritableStreamDefaultWriter): void {
    subject.close();
}

function checkWritableStreamDefaultWriterAbort(subject: WritableStreamDefaultWriter, reason: string): void {
    subject.abort(reason);
}

function checkWritableStreamDefaultWriterReleaseLock(subject: WritableStreamDefaultWriter): void {
    subject.releaseLock();
}

function checkWritableStreamDefaultWriterClosed(subject: WritableStreamDefaultWriter): void {
    subject.closed();
}
function checkWritableStreamDefaultWriterReady(subject: WritableStreamDefaultWriter): void {
    subject.ready();
}

function checkWritableStreamDefaultWriterDesiredSize(subject: WritableStreamDefaultWriter): void {
    subject.desiredSize();
}

function checkWritableStreamSinkFields(subject: WritableStreamSink): void {
    observe(subject.write);
    observe(subject.close);
    observe(subject.abort);
}

function checkWritableStreamSinkConstruction(): void {
    new WritableStreamSink();
}

function checkControllerOwners(
    input: owned<ReadableStreamSource>,
    output: owned<WritableStreamSink>,
    transform: owned<TransformStreamTransformer>,
): void {
    new ReadableStream(move(input));
    new WritableStream(move(output));
    new TransformStream(move(transform));
}
