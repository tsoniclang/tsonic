import { StringDecoder } from "../string_decoder";
import { ReadableSource } from "./contracts";

export async function bytes(source: owned<ReadableSource>): Task<uint8[]> {
    let chunks: uint8[][] = [];
    let total: uint32 = 0;
    const maxBytes: uint32 = 4294967295;
    try {
        while (true) {
            const chunk = await source.read();
            if (chunk === null) {
                break;
            }
            if (chunk.count > maxBytes - total) {
                throw new Error("ERR_OUT_OF_RANGE: The stream is too large for one byte array");
            }
            total += chunk.count;
            chunks.add(move(chunk));
        }
    } finally {
        source.close();
    }
    let result: uint8[] = [];
    result.resize(total, uint8(0));
    let offset: uint32 = 0;
    for (let i: uint32 = 0; i < chunks.count; i += 1) {
        const length = chunks[i].count;
        for (let j: uint32 = 0; j < length; j += 1) {
            result[offset + j] = chunks[i][j];
        }
        offset += length;
    }
    return move(result);
}

export function text(source: owned<ReadableSource>): Task<string> {
    return text(move(source), "utf8");
}

export async function text(
    source: owned<ReadableSource>,
    encoding: string
): Task<string> {
    let parts: string[] = [];
    try {
        let decoder = new StringDecoder(encoding);
        while (true) {
            const chunk = await source.read();
            if (chunk === null) {
                break;
            }
            const piece = decoder.write(chunk);
            if (piece !== "") {
                parts.add(move(piece));
            }
        }
        const tail = decoder.end();
        if (tail !== "") {
            parts.add(move(tail));
        }
    } finally {
        source.close();
    }
    return parts.join("");
}
