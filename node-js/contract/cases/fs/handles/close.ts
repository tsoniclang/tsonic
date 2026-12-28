import {
    OpenOptions,
    closeSync,
    existsSync,
    openSync,
    readSync,
    unlinkSync,
    writeFileSync,
    writeSync
} from "node:fs";
import { open } from "node:fs/promises";
import { stdout } from "node:process";

function closeSyncHandle(path: string): void {
    const syncHandle = openSync(path, new OpenOptions("r+"));
    if (syncHandle.isClosed()) throw new Error("sync open closed");
    let buffer: uint8[] = [0, 0, 0, 0];
    if (readSync(syncHandle, buffer, 0) !== 4) throw new Error("sync read");
    closeSync(syncHandle);
    if (!syncHandle.isClosed()) throw new Error("sync closed state");
    closeSync(syncHandle);
    if (!syncHandle.isClosed()) throw new Error("sync close idempotent");

    try { readSync(syncHandle, buffer, 0); throw new Error("closed read accepted"); }
    catch (error) { if (!error.message.startsWith("EBADF")) throw move(error); stdout().write("sync read closed\n"); }
    try { writeSync(syncHandle, "x", 0); throw new Error("closed write accepted"); }
    catch (error) { if (!error.message.startsWith("EBADF")) throw move(error); stdout().write("sync write closed\n"); }
    closeSync(syncHandle);
    if (!syncHandle.isClosed()) throw new Error("sync close again");
}

export async function main(): Task<void> {
    const path = "test-handle-2.txt";
    try {
        writeFileSync(path, "abcd");
        closeSyncHandle(path);

        const asyncHandle = await open(path, new OpenOptions("r+"));
        const firstClose = asyncHandle.close();
        const secondClose = asyncHandle.close();
        await move(firstClose);
        await move(secondClose);
        if (!asyncHandle.isClosed()) throw new Error("async closed state");
        await asyncHandle.close();
        stdout().write("concurrent close\n");

        const readAfter = asyncHandle.read(0, 1);
        try { await move(readAfter); throw new Error("async closed read accepted"); }
        catch (error) { if (!error.message.startsWith("EBADF")) throw move(error); stdout().write("async read closed\n"); }
        const writeAfter = asyncHandle.write("x", 0);
        try { await move(writeAfter); throw new Error("async closed write accepted"); }
        catch (error) { if (!error.message.startsWith("EBADF")) throw move(error); stdout().write("async write closed\n"); }
        const statAfter = asyncHandle.stat();
        try { await move(statAfter); throw new Error("async closed stat accepted"); }
        catch (error) { if (!error.message.startsWith("EBADF")) throw move(error); stdout().write("async stat closed\n"); }
        const truncateAfter = asyncHandle.truncate(1);
        try { await move(truncateAfter); throw new Error("async closed truncate accepted"); }
        catch (error) { if (!error.message.startsWith("EBADF")) throw move(error); stdout().write("async truncate closed\n"); }
        const syncAfter = asyncHandle.sync();
        try { await move(syncAfter); throw new Error("async closed sync accepted"); }
        catch (error) { if (!error.message.startsWith("EBADF")) throw move(error); stdout().write("async sync closed\n"); }
        await asyncHandle.close();
        stdout().write("async close idempotent\n");

        const busy = await open(path, new OpenOptions("r+"));
        const pendingRead = busy.read(0, 4);
        const closing = busy.close();
        const finishing = busy.close();
        if (!busy.isClosed()) throw new Error("pending close admission");
        await move(finishing);
        await move(closing);
        const result = await move(pendingRead);
        if (result.count !== 4 || result[0] !== 97 || result[3] !== 100) throw new Error("pending read");
    } finally {
        if (existsSync(path)) unlinkSync(path);
    }
}
