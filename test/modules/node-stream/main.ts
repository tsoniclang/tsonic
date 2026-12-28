import { Readable, PassThrough, pipeline, getDefaultHighWaterMark } from "node:stream";

export async function main(): Task<void> {
    const input = Readable.from("text");
    if (input.isDisturbed() || getDefaultHighWaterMark(false) === 0) throw new Error("stream");
    input.close();
    await pipeline(Readable.from("abc"), new PassThrough());
}
