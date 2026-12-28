import {
    brotliCompressSync, brotliDecompressSync, brotliDecompress, createBrotliDecompress,
    zstdCompressSync, zstdDecompressSync, zstdDecompress, createZstdDecompress
} from "node:zlib";
import { Transform } from "node:stream";

function check(data: Slice<uint8>, length: uint32): void {
    if (data.len() !== length) throw new Error("decoded length");
    for (const byte of data) if (byte !== 65) throw new Error("decoded content");
}

async function stream(decoder: owned<Transform>, first: owned<uint8[]>, last: owned<uint8[]>, length: uint32): Task<void> {
    await decoder.write(move(first));
    await decoder.write(move(last));
    await decoder.end();
    let result: uint8[] = [];
    while (true) {
        const chunk = await decoder.read();
        if (chunk === null) break;
        for (const byte of chunk) result.push(byte);
    }
    check(result, length);
}

export async function main(): Task<void> {
    const data: uint8[] = [65];
    const junk: uint8[] = [106, 117, 110, 107];
    const br = brotliCompressSync(data);
    const zs = zstdCompressSync(data);
    check(brotliDecompressSync([...br, ...junk]), 1);
    check(await brotliDecompress([...br, ...junk]), 1);
    check(zstdDecompressSync([...zs, ...junk]), 1);
    check(await zstdDecompress([...zs, ...junk]), 1);
    await stream(createBrotliDecompress(), [...br], [...junk], 1);
    await stream(createZstdDecompress(), [...zs], [...junk], 1);
    const skip: uint8[] = [80, 42, 77, 24, 1, 0, 0, 0, 170];
    check(zstdDecompressSync([...zs, ...skip, ...zs]), 2);
    for (let split: uint32 = 0; split < 4; split += 1) {
        let first: uint8[] = [...zs];
        let last: uint8[] = [];
        for (let i: uint32 = 0; i < zs.len(); i += 1) {
            if (i < split) first.push(zs[i]);
            else last.push(zs[i]);
        }
        await stream(createZstdDecompress(), move(first), move(last), 2);
    }
}
