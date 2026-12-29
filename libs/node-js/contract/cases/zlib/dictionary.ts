import { startsWith, toBytes } from "common:text";
import { ZlibOptions, deflate, inflateSync, gzipSync, gunzipSync, crc32 } from "node:zlib";
import { stdout } from "node:process";

export async function main(): Task<void> {
    let options = new ZlibOptions();
    options.dictionary = [65, 66, 67];
    const data: uint8[] = [65, 66, 67, 65, 66, 67];
    const pending = deflate(move(data), options);
    options.dictionary = [0];
    const result = await move(pending);
    options.dictionary = [65, 66, 67];
    const plain = inflateSync(result, options);
    if (plain.len() !== 6 || plain[5] !== 67) throw new Error("dictionary not retained");
    const input = "123456789".toBytes();
    if (crc32(input) !== 0xcbf43926) throw new Error("checksum");
    const compressed = gzipSync(input);
    let limited = new ZlibOptions();
    limited.maxOutputLength = 2;
    try { const out = gunzipSync(compressed, limited); }
    catch (error) {
        if (!error.message.startsWith("ERR_BUFFER_TOO_LARGE")) throw move(error);
        stdout().write("limited\n");
    }
    try { const invalid = gunzipSync(input); }
    catch (error) {
        if (!error.message.startsWith("Z_DATA_ERROR")) throw move(error);
        stdout().write("invalid\n");
    }
}
