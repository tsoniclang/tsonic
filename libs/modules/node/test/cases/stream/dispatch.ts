import { toBytes } from "common:text";
import { Sequence, AsyncSequence } from "lang:sequences";
import {
    getDefaultHighWaterMark,
    setDefaultHighWaterMark,
    Readable,
    Writable,
    Duplex,
    Transform,
    PassThrough,
    pipeline,
    finished,
    ReadableSource,
    WritableSink,
    StreamCompletion,
    StreamStage
} from "node:stream";
import { text } from "node:stream/consumers";
import { stdout } from "node:process";

function check(ok: boolean, label: string): void {
    if (!ok) throw new Error(label);
}

function checkText(actual: string, expected: string, label: string): void {
    if (actual !== expected) throw new Error(label);
}

function checkBytes(actual: uint8[] | null, expected: uint8[], label: string): void {
    if (actual === null || actual.len() !== expected.len()) throw new Error(label);
    for (let i: uint32 = 0; i < expected.len(); i += 1) {
        if (actual[i] !== expected[i]) throw new Error(label);
    }
}

async function keep(data: owned<uint8[]>): Task<uint8[]> {
    return move(data);
}

async function requireP(data: owned<uint8[]>): Task<uint8[]> {
    if (data.len() !== 1 || data[0] !== 80) throw new Error("pipeline input");
    return move(data);
}

function* pieces(): Sequence<uint8[]> {
    yield "first ".toBytes();
    yield "last".toBytes();
}

export async function main(): Task<void> {
    const defaultBytes = getDefaultHighWaterMark(false);
    const defaultObjects = getDefaultHighWaterMark(true);
    try {
        setDefaultHighWaterMark(false, 256);
        check(getDefaultHighWaterMark(false) === 256, "set bytes hwm");
        setDefaultHighWaterMark(true, 8);
        check(getDefaultHighWaterMark(true) === 8, "set objects hwm");

        await sourceAndStage();
        await sinks();
        await values();
        await pipelineChecks();
    } finally {
        setDefaultHighWaterMark(false, defaultBytes);
        setDefaultHighWaterMark(true, defaultObjects);
    }
    stdout().write("stream dispatch ok\n");
}

async function* broken(): AsyncSequence<uint8[]> {
    yield "first".toBytes();
    throw new Error("sequence failed");
}

async function sourceAndStage(): Task<void> {
    const failed = new Readable(broken());
    if ((await failed.read()) === null) throw new Error("missing first chunk");
    try {
        await failed.read();
        throw new Error("missing sequence error");
    } catch (error) {
        if (error.message !== "sequence failed") throw move(error);
    }
    failed.close();
    const fragments = Readable.from(pieces());
    checkText(await text(move(fragments)), "first last", "sequence");
    const raw: uint8[] = [65, 66];
    const source: ReadableSource = Readable.from(move(raw));
    checkBytes(await source.read(), [65, 66], "readable source read");
    check((await source.read()) === null, "readable source eof");
    source.close();

    const stageBase = new PassThrough();
    const stage: StreamStage = move(stageBase);
    const pending = stage.read();
    const stageData: uint8[] = [83];
    await stage.write(move(stageData));
    checkBytes(await move(pending), [83], "stage write");
    await stage.end();
    check((await stage.read()) === null, "stage eof");
    stage.close();
}

async function sinks(): Task<void> {
    const writableCore = new PassThrough();
    const writableDrain: ReadableSource = writableCore.clone();
    const writableDrainWriter: WritableSink = move(writableCore);
    const writable = new Writable(move(writableDrainWriter));
    const sink: WritableSink = writable.clone();
    const completion: StreamCompletion = writable.clone();
    const writableTask = text(move(writableDrain), "utf8");
    check(!writable.writableEnded(), "writable open");
    const directData: uint8[] = [86];
    await writable.write(move(directData));
    const sinkData: uint8[] = [87];
    await sink.write(move(sinkData));
    await sink.end();
    check(writable.writableEnded(), "writable ended");
    checkText(await move(writableTask), "VW", "writable output");
    sink.close();
    await completion.finished();

    const textBase = Readable.from("text");
    const textSource: ReadableSource = move(textBase);
    checkText(await text(move(textSource), "utf8"), "text", "text encoding");

    const finBase = Readable.from("fin");
    const finRead: ReadableSource = finBase.clone();
    const finDone: StreamCompletion = move(finBase);
    checkText(await text(move(finRead), "utf8"), "fin", "fin text");
    await finished(move(finDone));

    const rf = Readable.from("rf");
    const rfRead: ReadableSource = rf.clone();
    checkText(await text(move(rfRead), "utf8"), "rf", "readable text");
    rf.close();
    await rf.finished();
}

async function values(): Task<void> {
    const pt = new PassThrough();
    const ptSeq = pt.values();
    const ptReader: ReadableSource = new Readable(move(ptSeq));
    const ptTask = text(move(ptReader), "utf8");
    const ptData: uint8[] = [80, 84];
    await pt.write(move(ptData));
    await pt.end();
    checkText(await move(ptTask), "PT", "pass values");
    pt.close();

    const tr = new Transform(keep);
    const trSeq = tr.values();
    const trReader: ReadableSource = new Readable(move(trSeq));
    const trTask = text(move(trReader), "utf8");
    const trData: uint8[] = [65];
    await tr.write(move(trData));
    await tr.write("BC");
    check(!tr.isClosed(), "transform open");
    await tr.end();
    await tr.end();
    checkText(await move(trTask), "ABC", "transform values");
    tr.close();
    check(tr.isClosed(), "transform closed");

    const dupRead = Readable.from("DU");
    const dupReader: ReadableSource = move(dupRead);
    const dupWriterCore = new PassThrough();
    const dupWriterProbe: ReadableSource = dupWriterCore.clone();
    const dupWriter: WritableSink = move(dupWriterCore);
    const duplex = new Duplex(move(dupReader), move(dupWriter));
    check(!duplex.isClosed(), "duplex open");
    const dupPending = dupWriterProbe.read();
    const dupData: uint8[] = [68, 85];
    await duplex.write(move(dupData));
    checkBytes(await move(dupPending), [68, 85], "duplex write");
    const dupSeq = duplex.values();
    const dupSeqReader: ReadableSource = new Readable(move(dupSeq));
    checkText(await text(move(dupSeqReader), "utf8"), "DU", "duplex values");
    duplex.close();
    check(duplex.isClosed(), "duplex closed");
}

async function pipelineChecks(): Task<void> {
    const pipeSrcBase = Readable.from("P");
    const pipeSrc: ReadableSource = move(pipeSrcBase);
    const pipeStage = new Transform(requireP);
    const pipeStageIface: StreamStage = move(pipeStage);
    const pipeDestCore = new PassThrough();
    const pipeDestDrain: ReadableSource = pipeDestCore.clone();
    const pipeDestProbe = pipeDestCore.clone();
    const pipeDest: WritableSink = move(pipeDestCore);
    const pipeDrainTask = text(move(pipeDestDrain), "utf8");
    await pipeline(move(pipeSrc), move(pipeStageIface), move(pipeDest));
    checkText(await move(pipeDrainTask), "P", "pipeline output");
    check(pipeDestProbe.isClosed(), "pipeline closed");

    const readablePipe = Readable.from("P");
    const pipeTarget = new Transform(requireP);
    const pipeTargetDrain: ReadableSource = pipeTarget.clone();
    const pipeTargetProbe = pipeTarget.clone();
    const pipeTargetSink: WritableSink = move(pipeTarget);
    const targetDrainTask = text(move(pipeTargetDrain), "utf8");
    await readablePipe.pipe(move(pipeTargetSink));
    checkText(await move(targetDrainTask), "P", "pipe output");
    check(readablePipe.isClosed(), "pipe source closed");
    check(pipeTargetProbe.isClosed(), "pipe dest closed");
}
