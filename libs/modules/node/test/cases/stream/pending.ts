import { startsWith } from "common:text";
import { PassThrough } from "node:stream";
import { stdout } from "node:process";

export async function main(): Task<void> {
    const pass = new PassThrough();
    const first = pass.read();
    try { const second = await pass.read(); }
    catch (error) {
        if (!error.message.startsWith("ERR_STREAM_BUSY")) throw move(error);
        stdout().write("busy\n");
    }
    pass.close();
    try { const result = await move(first); }
    catch (error) {
        if (!error.message.startsWith("ERR_STREAM_PREMATURE_CLOSE")) throw move(error);
        stdout().write("closed\n");
    }
}
