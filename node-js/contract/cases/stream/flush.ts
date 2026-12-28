import { Readable, WritableSink, PassThrough, StreamStage, Transform, pipeline } from "node:stream";
import { stdout } from "node:process";

async function plus(data: owned<uint8[]>): Task<uint8[]> {
    let row = move(data);
    row[0] += 1;
    return move(row);
}

async function flush(): Task<uint8[]> {
    throw new Error("flush failed");
}

class Sink implements WritableSink {
    async write(data: owned<uint8[]>): Task<void> {
        if (data[0] === 67) stdout().write("C\n");
        else if (data[0] === 10) stdout().write("flush\n");
        else throw new Error("wrong output");
    }
    async end(): Task<void> { stdout().write("end\n"); }
    close(): void { stdout().write("close\n"); }
}

export async function main(): Task<void> {
    const stages: StreamStage[] = [
        new PassThrough(), new Transform(plus), new PassThrough(),
        new Transform(plus, flush), new PassThrough()
    ];
    try { await pipeline(Readable.from("A"), move(stages), new Sink()); }
    catch (error) { stdout().write(error.message + "\n"); }
}
