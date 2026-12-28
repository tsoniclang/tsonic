import { Atomic } from "common:atomic";
import { Rc } from "common:rc";
import { console } from "js:console";
import { ReadableStream, ReadableStreamSource, ReadableStreamDefaultController, TransformStream, StreamStrategy } from "js:streams";

export async function main(): Task<void> {
    const seen = new Rc<Atomic<uint32>>(new Atomic<uint32>(0));
    const written = seen.clone();
    let source = new ReadableStreamSource();
    source.pull = move(async (controller: ReadableStreamDefaultController): Task<void> => {
        const next = written.value.load() + 1;
        written.value.store(next);
        const bytes: uint8[] = [uint8(next)];
        controller.enqueue(move(bytes));
        if (next === 8) controller.close();
    });
    const input = new ReadableStream(move(source), new StreamStrategy(0));
    const first = new TransformStream();
    const last = new TransformStream();
    const middle = input.pipeThrough(first);
    const output = middle.pipeThrough(last);
    if (!first.writable().locked() || !last.writable().locked()) throw new Error("ports");
    const reader = output.getReader();
    const firstResult = await reader.read();
    if (firstResult.value === null || firstResult.value[0] !== 1) throw new Error("first item");
    if (seen.value.load() > 3) throw new Error("unbounded reads");
    let count: uint32 = 1;
    while (true) {
        const result = await reader.read();
        if (result.done) break;
        count += 1;
        if (result.value === null || result.value[0] !== uint8(count)) throw new Error("order");
    }
    reader.releaseLock();
    if (count !== 8 || output.locked()) throw new Error("completion");
    console.log("delivered");
}
