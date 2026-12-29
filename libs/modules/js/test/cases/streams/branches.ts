import { Atomic } from "common:atomic";
import { Rc } from "common:rc";
import { console } from "js:console";
import { Response } from "js:fetch";
import { ReadableStream, WritableStream, WritableStreamSink, WritableStreamDefaultController } from "js:streams";

export async function main(): Task<void> {
    let response = new Response("test");
    const body = response.body();
    if (body === null) throw new Error("missing response body");
    const count = new Rc<Atomic<uint32>>(new Atomic<uint32>(0));
    const seen = count.clone();
    let target = new WritableStreamSink();
    target.write = move(async (data: owned<uint8[]>, controller: WritableStreamDefaultController): Task<void> => {
        seen.value.store(seen.value.load() + data.len());
    });
    await body.pipeTo(new WritableStream(move(target)));
    if (count.value.load() !== 4 || !response.bodyUsed()) throw new Error("piped response");
    const bytes: uint8[] = [5, 7];
    const source = ReadableStream.from(move(bytes));
    const pair = source.tee();
    let sink = new WritableStreamSink();
    sink.write = async (data: owned<uint8[]>, controller: WritableStreamDefaultController): Task<void> => {
        let chunk = move(data);
        chunk[0] = 8;
    };
    const out = new WritableStream(move(sink));
    await pair[0].pipeTo(out);
    for await (const data of pair[1].values()) {
        if (data[0] !== 5) throw new Error("pipe mutated sibling");
        console.log("isolated");
    }
}
