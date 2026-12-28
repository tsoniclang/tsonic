import { startsWith } from "common:text";
import { Atomic } from "common:atomic";
import {
    createBrotliCompress,
    createBrotliDecompress,
    createDeflate,
    createDeflateRaw,
    createGunzip,
    gzipSync,
    createGzip,
    createInflate,
    createInflateRaw,
    createUnzip,
    createZstdCompress,
    createZstdDecompress,
    BrotliOptions,
    ZlibOptions,
    ZstdOptions
} from "node:zlib";
import { pipeline, Readable, StreamStage, WritableSink } from "node:stream";
import { stdout } from "node:process";

class Sink implements WritableSink {
    private readonly received: Atomic<uint32>;
    constructor() { this.received = new Atomic<uint32>(0); }
    async write(data: owned<uint8[]>): Task<void> {
        for (const byte of data) {
            const count = this.received.load();
            if (uint32(byte) !== 65 + count) throw new Error("wrong data");
            this.received.store(count + 1);
        }
    }
    async end(): Task<void> {
        if (this.received.load() !== 3) throw new Error("wrong length");
        stdout().write("received\n");
    }
    close(): void { stdout().write("closed\n"); }
}

async function closeDuringWrite(): Task<void> {
    let data: uint8[] = [];
    for (let i: uint32 = 0; i < 524288; i += 1) data.push(65);
    const compressed = gzipSync(data);
    let options = new ZlibOptions();
    options.chunkSize = 1024;
    const decoder = createGunzip(options);
    const pending = decoder.write(move(compressed));
    const first = await decoder.read();
    if (first === null || first.len() === 0 || first.len() >= data.len() || first[0] !== 65) {
        throw new Error("missing partial decompression");
    }
    decoder.close();
    try {
        await move(pending);
        throw new Error("closed write succeeded");
    } catch (error) {
        if (!error.message.startsWith("ERR_STREAM_PREMATURE_CLOSE:")) throw move(error);
    }
}

export async function main(): Task<void> {
    await closeDuringWrite();
    const stages: StreamStage[] = [createGzip(), createGunzip()];
    await pipeline(Readable.from("ABC"), move(stages), new Sink());
    let z = new ZlibOptions();
    z.chunkSize = 1024;
    let b = new BrotliOptions();
    b.chunkSize = 1024;
    let s = new ZstdOptions();
    s.chunkSize = 1024;

    const br0: StreamStage[] = [createBrotliCompress(), createBrotliDecompress()];
    await pipeline(Readable.from("ABC"), move(br0), new Sink());
    const br1: StreamStage[] = [createBrotliCompress(b), createBrotliDecompress(b)];
    await pipeline(Readable.from("ABC"), move(br1), new Sink());

    const d0: StreamStage[] = [createDeflate(), createInflate()];
    await pipeline(Readable.from("ABC"), move(d0), new Sink());
    const d1: StreamStage[] = [createDeflate(z), createInflate(z)];
    await pipeline(Readable.from("ABC"), move(d1), new Sink());

    const dr0: StreamStage[] = [createDeflateRaw(), createInflateRaw()];
    await pipeline(Readable.from("ABC"), move(dr0), new Sink());
    const dr1: StreamStage[] = [createDeflateRaw(z), createInflateRaw(z)];
    await pipeline(Readable.from("ABC"), move(dr1), new Sink());

    const g: StreamStage[] = [createGzip(z), createGunzip(z)];
    await pipeline(Readable.from("ABC"), move(g), new Sink());
    const u0: StreamStage[] = [createGzip(z), createUnzip()];
    await pipeline(Readable.from("ABC"), move(u0), new Sink());
    const u1: StreamStage[] = [createGzip(z), createUnzip(z)];
    await pipeline(Readable.from("ABC"), move(u1), new Sink());

    const zs0: StreamStage[] = [createZstdCompress(), createZstdDecompress()];
    await pipeline(Readable.from("ABC"), move(zs0), new Sink());
    const zs1: StreamStage[] = [createZstdCompress(s), createZstdDecompress(s)];
    await pipeline(Readable.from("ABC"), move(zs1), new Sink());
}
