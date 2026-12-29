import {
    Duplex,
    PassThrough,
    Readable,
    ReadableSource,
    StreamCompletion,
    StreamStage,
    Transform,
    Writable,
    WritableSink,
    compose,
    finished,
    getDefaultHighWaterMark,
    pipeline,
    setDefaultHighWaterMark,
} from "node:stream";

export async function main(): Task<void> {
    const input = Readable.from("text");
    if (input.isDisturbed() || getDefaultHighWaterMark(false) === 0) {
        throw new Error("stream");
    }
    input.close();
    await pipeline(Readable.from("abc"), new PassThrough());
}

// The checker validates these calls without executing host operations.

function checkDuplexConstruction(reader: owned<ReadableSource>, writer: owned<WritableSink>): void {
    new Duplex(move(reader), move(writer));
}

function checkDuplexRead(subject: Duplex): void {
    subject.read();
}
function checkDuplexValues(subject: Duplex): void {
    subject.values();
}
function checkDuplexWrite(subject: Duplex, data: string): void {
    subject.write(data);
}
function checkDuplexEnd(subject: Duplex): void {
    subject.end();
}
function checkDuplexFinished(subject: Duplex): void {
    subject.finished();
}
function checkDuplexClose(subject: Duplex): void {
    subject.close();
}
function checkDuplexIsClosed(subject: Duplex): void {
    subject.isClosed();
}
function checkPassThroughConstruction(): void {
    new PassThrough();
}
function checkPassThroughRead(subject: PassThrough): void {
    subject.read();
}
function checkPassThroughValues(subject: PassThrough): void {
    subject.values();
}
function checkPassThroughWrite(subject: PassThrough, data: string): void {
    subject.write(data);
}
function checkPassThroughEnd(subject: PassThrough): void {
    subject.end();
}
function checkPassThroughFinished(subject: PassThrough): void {
    subject.finished();
}
function checkPassThroughClose(subject: PassThrough): void {
    subject.close();
}
function checkPassThroughIsClosed(subject: PassThrough): void {
    subject.isClosed();
}
function checkReadableConstruction(source: owned<ReadableSource>): void {
    new Readable(move(source));
}
function checkReadableFrom(text: string): void {
    Readable.from(text);
}
function checkReadableRead(subject: Readable): void {
    subject.read();
}
function checkReadableValues(subject: Readable): void {
    subject.values();
}

function checkReadablePipe(subject: Readable, destination: owned<WritableSink>): void {
    subject.pipe(move(destination));
}

function checkReadableFinished(subject: Readable): void {
    subject.finished();
}
function checkReadableClose(subject: Readable): void {
    subject.close();
}
function checkReadableIsClosed(subject: Readable): void {
    subject.isClosed();
}
function checkReadableIsDisturbed(subject: Readable): void {
    subject.isDisturbed();
}
function checkReadableSourceRead(subject: ReadableSource): void {
    subject.read();
}
function checkReadableSourceClose(subject: ReadableSource): void {
    subject.close();
}
function checkStreamCompletionFinished(subject: StreamCompletion): void {
    subject.finished();
}
function checkStreamStageRead(subject: StreamStage): void {
    subject.read();
}
function checkStreamStageWrite(subject: StreamStage, data: owned<uint8[]>): void {
    subject.write(move(data));
}
function checkStreamStageEnd(subject: StreamStage): void {
    subject.end();
}
function checkStreamStageClose(subject: StreamStage): void {
    subject.close();
}
function checkTransformConstruction(duplex: owned<Duplex>): void {
    new Transform(move(duplex));
}
function checkTransformRead(subject: Transform): void {
    subject.read();
}
function checkTransformValues(subject: Transform): void {
    subject.values();
}
function checkTransformWrite(subject: Transform, data: string): void {
    subject.write(data);
}
function checkTransformEnd(subject: Transform): void {
    subject.end();
}
function checkTransformFinished(subject: Transform): void {
    subject.finished();
}
function checkTransformClose(subject: Transform): void {
    subject.close();
}
function checkTransformIsClosed(subject: Transform): void {
    subject.isClosed();
}
function checkWritableConstruction(sink: owned<WritableSink>): void {
    new Writable(move(sink));
}
function checkWritableWrite(subject: Writable, data: string): void {
    subject.write(data);
}
function checkWritableEnd(subject: Writable): void {
    subject.end();
}
function checkWritableFinished(subject: Writable): void {
    subject.finished();
}
function checkWritableClose(subject: Writable): void {
    subject.close();
}
function checkWritableWritableEnded(subject: Writable): void {
    subject.writableEnded();
}
function checkWritableIsClosed(subject: Writable): void {
    subject.isClosed();
}
function checkWritableSinkWrite(subject: WritableSink, data: owned<uint8[]>): void {
    subject.write(move(data));
}
function checkWritableSinkEnd(subject: WritableSink): void {
    subject.end();
}
function checkWritableSinkClose(subject: WritableSink): void {
    subject.close();
}

function checkCompose(first: owned<StreamStage>, next: owned<StreamStage>): void {
    compose(move(first), move(next));
}

function checkFinished(stream: owned<StreamCompletion>): void {
    finished(move(stream));
}
function checkGetDefaultHighWaterMark(objectMode: boolean): void {
    getDefaultHighWaterMark(objectMode);
}

function checkPipeline(source: owned<ReadableSource>, destination: owned<WritableSink>): void {
    pipeline(move(source), move(destination));
}

function checkSetDefaultHighWaterMark(objectMode: boolean, value: uint32): void {
    setDefaultHighWaterMark(objectMode, value);
}
