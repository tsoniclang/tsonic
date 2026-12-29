import { compose, PassThrough, StreamStage, Transform } from "node:stream";
import { stdout } from "node:process";

async function plus(data: owned<uint8[]>): Task<uint8[]> {
    let row = move(data);
    row[0] += 1;
    return move(row);
}

async function flush(): Task<uint8[]> {
    const data: uint8[] = [10];
    return move(data);
}

export async function main(): Task<void> {
    const one = compose(new PassThrough());
    const read = one.read();
    await one.write("Q");
    const row = await move(read);
    if (row === null || row[0] !== 81) throw new Error("identity");
    await one.end();
    const end = await one.read();
    if (end !== null) throw new Error("eof");
    await one.finished();
    one.close();
    stdout().write("single\n");
    const rest: StreamStage[] = [new Transform(plus), new PassThrough(), new Transform(plus, flush), new PassThrough()];
    const many = compose(new PassThrough(), ...move(rest));
    const first = many.read();
    await many.write("A");
    const changed = await move(first);
    if (changed === null || changed[0] !== 67) throw new Error("order");
    const final = many.read();
    await many.end();
    const tail = await move(final);
    if (tail === null || tail[0] !== 10) throw new Error("missing tail");
    const eof = await many.read();
    if (eof !== null) throw new Error("eof after flush");
    await many.finished();
    many.close();
    stdout().write("many\n");
}
