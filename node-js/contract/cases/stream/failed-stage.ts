import { finished, PassThrough, pipeline, Readable, ReadableSource, StreamCompletion, StreamStage, Transform, WritableSink } from "node:stream";
import { stdout } from "node:process";

async function explode(data: owned<uint8[]>): Task<uint8[]> {
    if (data.count !== 1 || data[0] !== 65) throw new Error("unexpected chunk");
    throw new Error("stage failed");
}

export async function main(): Task<void> {
    const source = Readable.from("A");
    let src: ReadableSource = copy(source);
    const stage = new Transform(explode);
    let st: StreamStage = copy(stage);
    let completion: StreamCompletion = copy(stage);
    const sink = new PassThrough();
    let dst: WritableSink = copy(sink);

    let reason = "";
    try {
        await pipeline(move(src), move(st), move(dst));
        throw new Error("pipeline succeeded");
    } catch (error) {
        reason = copy(error.message);
    }
    if (reason !== "stage failed") throw new Error("wrong pipeline failure");

    let completionReason = "";
    try {
        await finished(move(completion));
        throw new Error("finished succeeded");
    } catch (error) {
        completionReason = copy(error.message);
    }
    if (completionReason !== "stage failed") throw new Error("wrong completion failure");

    if (!source.isClosed()) throw new Error("source open");
    if (!stage.isClosed()) throw new Error("stage open");
    stage.close();
    if (!stage.isClosed()) throw new Error("stage close");
    if (!sink.isClosed()) throw new Error("sink open");

    let readFailure = "";
    try {
        const out = await sink.read();
        if (out !== null) throw new Error("output delivered");
    } catch (error) {
        readFailure = copy(error.message);
    }
    if (readFailure !== "ERR_STREAM_DESTROYED: The stream is destroyed") {
        throw new Error("output not blocked");
    }

    stdout().write("stream failed-stage ok\n");
}
