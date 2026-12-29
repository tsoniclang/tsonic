import { startsWith } from "common:text";
import { PassThrough } from "node:stream";
import { stdout } from "node:process";

function pending(): Task<uint8[] | null> {
    const pass = new PassThrough();
    const other = pass.clone();
    return other.read();
}

export async function main(): Task<void> {
    try { const result = await pending(); }
    catch (error) {
        if (!error.message.startsWith("ERR_STREAM_PREMATURE_CLOSE")) throw move(error);
        stdout().write("released\n");
    }
}
