import { startsWith } from "common:text";
import { PassThrough } from "node:stream";
import { stdout } from "node:process";

export async function main(): Task<void> {
    const pass = new PassThrough();
    pass.close();
    pass.close();
    if (!pass.isClosed()) throw new Error("closed state");
    let failures: uint32 = 0;
    try { await pass.read(); }
    catch (error) { if (error.message.startsWith("ERR_STREAM_DESTROYED:")) failures += 1; }
    try { await pass.write("x"); }
    catch (error) { if (error.message.startsWith("ERR_STREAM_DESTROYED:")) failures += 1; }
    try { await pass.end(); }
    catch (error) { if (error.message.startsWith("ERR_STREAM_DESTROYED:")) failures += 1; }
    try { await pass.finished(); }
    catch (error) { if (error.message.startsWith("ERR_STREAM_PREMATURE_CLOSE:")) failures += 1; }
    if (failures !== 4) throw new Error("operations after premature close");
    stdout().write("pass-status ok\n");
}
