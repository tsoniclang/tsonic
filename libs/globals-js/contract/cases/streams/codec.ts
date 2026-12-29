import { startsWith, toBytes } from "common:text";
import { console } from "js:console";
import { ReadableStream, CompressionStream, DecompressionStream } from "js:streams";

async function roundtrip(format: string): Task<void> {
    const data = "abc".toBytes();
    const input = ReadableStream.from(move(data));
    const encode = new CompressionStream(format);
    const decode = new DecompressionStream(format);
    const encoded = input.pipeTo(encode.writable());
    const decoded = encode.readable().pipeTo(decode.writable());
    let count: uint32 = 0;
    for await (const bytes of decode.readable().values()) {
        for (const b of bytes) {
            if (b !== uint8(97 + count)) throw new Error("value");
            count += 1;
        }
    }
    await move(encoded);
    await move(decoded);
    if (count !== 3) throw new Error("length");
}

export async function main(): Task<void> {
    await roundtrip("gzip");
    await roundtrip("deflate");
    await roundtrip("deflate-raw");
    try { new CompressionStream("bad"); throw new Error("invalid format accepted"); }
    catch (error) { if (!error.message.startsWith("ERR_INVALID_ARG_VALUE:")) throw move(error); }
    console.log("gzip");
}
