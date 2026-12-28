import {
    OpenOptions,
    closeSync,
    existsSync,
    openSync,
    readFileSync,
    unlinkSync,
    writeFileSync,
    writeSync
} from "node:fs";
import { open } from "node:fs/promises";
import { stdout } from "node:process";

async function validateOpening(path: string, missing: string): Task<void> {
    const defaults = new OpenOptions("w");
    if (defaults.flags !== "w" || defaults.mode !== null) throw new Error("defaults");
    stdout().write("options default\n");

    writeFileSync(path, "LONG");
    const badFlags = new OpenOptions("not-a-flag");
    try { openSync(path, badFlags); throw new Error("bad flags sync accepted"); }
    catch (error) { if (!error.message.startsWith("ERR_INVALID_ARG_VALUE")) throw move(error); stdout().write("invalid flags sync\n"); }
    const badFlagsTask = open(path, badFlags);
    try { await move(badFlagsTask); throw new Error("bad flags task accepted"); }
    catch (error) { if (!error.message.startsWith("ERR_INVALID_ARG_VALUE")) throw move(error); stdout().write("invalid flags task\n"); }

    const existing = new OpenOptions("wx");
    try { openSync(path, existing); throw new Error("wx sync accepted"); }
    catch (error) { if (!error.message.startsWith("EEXIST")) throw move(error); stdout().write("exists sync\n"); }
    const existingTask = open(path, existing);
    try { await move(existingTask); throw new Error("wx task accepted"); }
    catch (error) { if (!error.message.startsWith("EEXIST")) throw move(error); stdout().write("exists task\n"); }

    try { openSync(missing); throw new Error("missing sync accepted"); }
    catch (error) { if (!error.message.startsWith("ENOENT")) throw move(error); stdout().write("missing sync\n"); }
    const missingTask = open(missing);
    try { await move(missingTask); throw new Error("missing task accepted"); }
    catch (error) { if (!error.message.startsWith("ENOENT")) throw move(error); stdout().write("missing task\n"); }
}

export async function main(): Task<void> {
    const path = "test-handle-3.txt";
    const missing = "test-handle-missing.txt";
    try {
        await validateOpening(path, missing);

        const rw = await open(path, new OpenOptions("r+"));
        const wrote = await rw.write("Z", 1);
        if (wrote !== 1) throw new Error("r+ write");
        const bytes = await rw.read(0, 4);
        if (bytes.count !== 4 || bytes[0] !== 0x4C || bytes[1] !== 0x5A || bytes[2] !== 0x4E || bytes[3] !== 0x47) throw new Error("r+ read");
        await rw.close();
        if (readFileSync(path, "utf8") !== "LZNG") throw new Error("r+ text");
        stdout().write("r+ positioning\n");

        const appended = openSync(path, new OpenOptions("a"));
        if (writeSync(appended, "E", null) !== 1) throw new Error("append write");
        closeSync(appended);
        if (readFileSync(path, "utf8") !== "LZNGE") throw new Error("append text");
        stdout().write("append flag\n");

        const truncated = await open(path, new OpenOptions("w"));
        const wroteQ = await truncated.write("Q", null);
        if (wroteQ !== 1) throw new Error("w write");
        await truncated.close();
        if (readFileSync(path, "utf8") !== "Q") throw new Error("w text");
        stdout().write("w truncates\n");

        let modeOptions = new OpenOptions("w");
        modeOptions.mode = 384;
        const created = openSync(path, modeOptions);
        if (writeSync(created, "M", null) !== 1) throw new Error("mode write");
        closeSync(created);
        if (readFileSync(path, "utf8") !== "M") throw new Error("mode text");
        stdout().write("mode option\n");

        const readOnly = await open(path);
        const one = await readOnly.read(0, 1);
        if (one.count !== 1 || one[0] !== 0x4D) throw new Error("default open read");
        await readOnly.close();
        stdout().write("default open\n");
        const text = readFileSync(path, "utf8");
        if (text !== "M") throw new Error("final text");
        stdout().write(text + "\n");
    } finally {
        if (existsSync(path)) unlinkSync(path);
    }
}
