import { startsWith } from "common:text";
import {
    OpenOptions,
    readFileSync,
    writeFileSync
} from "node:fs";
import { open } from "node:fs/promises";
import { stdout } from "node:process";

async function readOnlyWrites(path: string): Task<void> {
    const readOnly = await open(path, new OpenOptions("r"));
    try {
        const badText = readOnly.write("x", null);
        try {
            await move(badText);
            throw new Error("read-only text write accepted");
        } catch (error) {
            if (!error.message.startsWith("EBADF")) throw move(error);
        }

        let one: uint8[] = [1];
        const badBytes = readOnly.write(move(one), null);
        try {
            await move(badBytes);
            throw new Error("read-only bytes write accepted");
        } catch (error) {
            if (!error.message.startsWith("EBADF")) throw move(error);
        }

        const unchanged = readFileSync(path, "utf8");
        if (unchanged !== "ABC") throw new Error("contents changed");
    } finally {
        readOnly.closeSync();
    }
}

export async function main(): Task<void> {
    const path = "empty-io.txt";
    writeFileSync(path, "ABC");

    let options = new OpenOptions("r+");
    options.mode = 384;
    const file = await open(path, options);
    try {
        let empty: uint8[] = [];
        if (file.readSync(empty, null) !== 0) throw new Error("empty readSync");
        if (file.writeSync(empty, null) !== 0) throw new Error("empty bytes writeSync");
        if (file.writeSync("", null) !== 0) throw new Error("empty string writeSync");
        if (await file.write("", null) !== 0) throw new Error("empty async string");
        if (await file.write(move(empty), null) !== 0) throw new Error("empty async bytes");
        const none = await file.read(null, 0);
        if (none.len() !== 0) throw new Error("zero async read");
        const first = await file.read(null, 1);
        if (first.len() !== 1 || first[0] !== 65) throw new Error("cursor changed");
    } finally {
        file.closeSync();
    }

    await readOnlyWrites(path);

    const writeOnly = await open(path, new OpenOptions("a"));
    try {
        const badRead = writeOnly.read(null, 3);
        try {
            await move(badRead);
            throw new Error("write-only append read accepted");
        } catch (error) {
            if (!error.message.startsWith("EBADF")) throw move(error);
        }
    } finally {
        writeOnly.closeSync();
    }

    stdout().write("file-empty ok\n");
}
