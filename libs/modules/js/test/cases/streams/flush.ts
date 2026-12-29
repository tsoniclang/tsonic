import { console } from "js:console";
import { TransformStream, TransformStreamTransformer, TransformStreamDefaultController, StreamStrategy } from "js:streams";
function need(ok: boolean, msg: string): void { if (!ok) throw new Error(msg); }
function bytesEqual(a: uint8[], b: uint8[]): boolean {
    if (a.len() !== b.len()) return false;
    let i: uint32 = 0;
    while (i < a.len()) {
        if (a[i] !== b[i]) return false;
        i += 1;
    }
    return true;
}
function checkCaptured(chunks: uint8[][]): void {
    need(chunks.len() === 3, "chunk count");
    let e1: uint8[] = [2, 3]; let e2: uint8[] = [4, 5, 6]; let e3: uint8[] = [7, 8];
    need(bytesEqual(chunks[0], e1), "chunk 1");
    need(bytesEqual(chunks[1], e2), "chunk 2");
    need(bytesEqual(chunks[2], e3), "chunk 3");
}
async function checkTransform(): Task<void> {
    let t = new TransformStreamTransformer();
    t.transform = async (chunk: owned<uint8[]>, c: TransformStreamDefaultController): Task<void> => {
        if (chunk.len() === 2) {
            need(chunk[0] === 1 && chunk[1] === 2, "input 1");
            need((c.desiredSize() ?? -1) === 100, "size 1");
            let out: uint8[] = [2, 3]; c.enqueue(move(out));
        } else if (chunk.len() === 3) {
            need(chunk[0] === 3 && chunk[1] === 4 && chunk[2] === 5, "input 2");
            need((c.desiredSize() ?? -1) === 99, "size 2");
            let out: uint8[] = [4, 5, 6]; c.enqueue(move(out));
        } else { throw new Error("input count"); }
    };
    t.flush = async (c: TransformStreamDefaultController): Task<void> => {
        need((c.desiredSize() ?? -1) === 98, "flush size");
        let out: uint8[] = [7, 8]; c.enqueue(move(out));
    };
    let stream = new TransformStream(move(t), new StreamStrategy(100), new StreamStrategy(100));
    let writer = stream.writable().getWriter(); let reader = stream.readable().getReader();
    need((writer.desiredSize() ?? -1) === 100, "writer size");
    let a: uint8[] = [1, 2]; await writer.write(move(a));
    let b: uint8[] = [3, 4, 5]; await writer.write(move(b));
    await writer.close();
    let captured: uint8[][] = []; let i: uint32 = 0;
    while (i < 3) {
        const r = await reader.read(); const { done, value } = move(r);
        if (done || value === null) throw new Error("early done");
        captured.push(move(value)); i += 1;
    }
    const end = await reader.read(); const { done: ended, value: endValue } = move(end);
    need(ended && endValue === null, "missing end");
    await reader.closed();
    checkCaptured(captured);
    writer.releaseLock();
    reader.releaseLock();
}
async function checkTerminate(): Task<void> {
    let t = new TransformStreamTransformer();
    t.transform = async (chunk: owned<uint8[]>, c: TransformStreamDefaultController): Task<void> => {
        need(chunk.len() === 1 && chunk[0] === 9, "terminate input");
        c.terminate();
    };
    let stream = new TransformStream(move(t), new StreamStrategy(8), new StreamStrategy(8));
    let writer = stream.writable().getWriter();
    let reader = stream.readable().getReader(); let rejected = false;
    const data: uint8[] = [9];
    await writer.write(move(data));
    try {
        await writer.close();
    } catch (error) { rejected = true; }
    need(rejected, "terminate close on writable");
    const r = await reader.read(); const { done, value } = move(r);
    need(done && value === null, "terminate close");
    await reader.closed();
    writer.releaseLock();
    reader.releaseLock();
}
export async function main(): Task<void> {
    await checkTransform();
    await checkTerminate();
    console.log("streams flush ok");
}
