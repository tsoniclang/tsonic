import {
    OpenOptions,
    appendFileSync,
    closeSync,
    existsSync,
    openSync,
    readFileSync,
    readSync,
    statSync,
    truncateSync,
    unlinkSync,
    writeFileSync,
    writeSync
} from "node:fs";
import { stdout } from "node:process";

function fileContents(path: string): void {
    const bytes = readFileSync(path);
    if (bytes.count !== 3 || bytes[0] !== 0x5A || bytes[1] !== 0x42 || bytes[2] !== 0x78) throw new Error("file bytes");
    const text = readFileSync(path, "utf8");
    if (text !== "ZBx") throw new Error("file text");
    stdout().write("bytes " + text + "\n");

    let suffix: uint8[] = [0x21, 0x3F];
    appendFileSync(path, suffix);
    const appended = readFileSync(path, "utf8");
    if (appended !== "ZBx!?") throw new Error("append text");
    stdout().write("append " + appended + "\n");

    try { readFileSync(path, "bogus"); throw new Error("bad encoding accepted"); }
    catch (error) { if (!error.message.startsWith("ERR_INVALID_ARG_VALUE")) throw move(error); stdout().write("bad encoding\n"); }
    writeFileSync(path, "hello");
    const replaced = readFileSync(path, "utf8");
    if (replaced !== "hello") throw new Error("writeFile text");
    stdout().write("writeFile " + replaced + "\n");
}

export function main(): void {
    const path = "test-handle-4.txt";
    try {
        let original: uint8[] = [0x41, 0x42, 0x43, 0x44, 0x45];
        writeFileSync(path, original);
        const initial = statSync(path);
        if (initial.size !== 5 || !initial.isFile() || initial.isDirectory() || initial.isSymbolicLink()) throw new Error("initial stat");
        const handle = openSync(path, new OpenOptions("r+"));

        let patch: uint8[] = [0x78, 0x79];
        if (writeSync(handle, patch, 2) !== 2) throw new Error("write patch");
        if (writeSync(handle, "Z", null) !== 1) throw new Error("write cursor");
        let empty: uint8[] = [];
        if (writeSync(handle, empty, 1) !== 0) throw new Error("write empty");

        let atPosition: uint8[] = [0, 0, 0];
        if (readSync(handle, atPosition, 2) !== 3) throw new Error("read position count");
        if (atPosition[0] !== 0x78 || atPosition[1] !== 0x79 || atPosition[2] !== 0x45) throw new Error("read position bytes");
        let atCursor: uint8[] = [0, 0, 0];
        if (readSync(handle, atCursor, null) !== 3) throw new Error("read cursor count");
        if (atCursor[0] !== 0x42 || atCursor[1] !== 0x78 || atCursor[2] !== 0x79) throw new Error("read cursor bytes");
        let tail: uint8[] = [0, 0, 0];
        if (readSync(handle, tail, null) !== 1) throw new Error("read tail count");
        if (tail[0] !== 0x45 || tail[1] !== 0 || tail[2] !== 0) throw new Error("read tail bytes");
        let eof: uint8[] = [0, 0, 0];
        if (readSync(handle, eof, 5) !== 0) throw new Error("read eof");

        truncateSync(path, 3);
        if (statSync(path).size !== 3) throw new Error("truncate stat");

        try { readSync(handle, atCursor, -1); throw new Error("negative read accepted"); }
        catch (error) { if (!error.message.startsWith("ERR_OUT_OF_RANGE")) throw move(error); stdout().write("negative read\n"); }
        try { writeSync(handle, patch, -1); throw new Error("negative write accepted"); }
        catch (error) { if (!error.message.startsWith("ERR_OUT_OF_RANGE")) throw move(error); stdout().write("negative write\n"); }
        try { truncateSync(path, -1); throw new Error("negative truncate accepted"); }
        catch (error) { if (!error.message.startsWith("ERR_OUT_OF_RANGE")) throw move(error); stdout().write("negative truncate\n"); }

        let byMethod: uint8[] = [91, 0, 0, 0, 93];
        if (handle.readSync(byMethod.slice(1, 4), 0) !== 3 || byMethod[1] !== 0x5A || byMethod[3] !== 0x78) {
            throw new Error("method read");
        }
        if (byMethod[0] !== 91 || byMethod[4] !== 93) throw new Error("read outside slice");
        if (handle.writeSync("Z", 0) !== 1 || handle.writeSync(byMethod.slice(1, 4), 0) !== 3) {
            throw new Error("method write");
        }
        handle.closeSync();
        closeSync(handle);
        if (!handle.isClosed()) throw new Error("closed state");
        fileContents(path);
    } finally {
        if (existsSync(path)) unlinkSync(path);
    }
}
