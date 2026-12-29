import { startsWith } from "common:text";
import { OpenOptions, existsSync, readFileSync, unlinkSync } from "node:fs";
import { open } from "node:fs/promises";
import { stdout } from "node:process";

async function writeAndTruncate(path: string): Task<void> {
    const writer = await open(path, new OpenOptions("w+"));
    let written = await writer.write("1234", null);
    if (written !== 4) throw new Error("write cursor");
    let patch: uint8[] = [0x41, 0x42];
    written = await writer.write(move(patch), 1);
    if (written !== 2) throw new Error("write position");
    written = await writer.write("Z", null);
    if (written !== 1) throw new Error("write after position");
    written = await writer.write("C", 2);
    if (written !== 1) throw new Error("write overwrite");
    let empty: uint8[] = [];
    written = await writer.write(move(empty), 0);
    if (written !== 0) throw new Error("write empty");
    const five = await writer.stat();
    if (five.size !== 5 || !five.isFile() || five.isDirectory() || five.isSymbolicLink()) {
        throw new Error("stat five");
    }
    await writer.truncate(3);
    const three = await writer.stat();
    if (three.size !== 3 || !three.isFile()) throw new Error("stat three");
    await writer.sync();
    await writer.close();
    if (!writer.isClosed()) throw new Error("writer closed");
}

export async function main(): Task<void> {
    const path = "test-handle-1.txt";
    try {
        await writeAndTruncate(path);

        const reader = await open(path, new OpenOptions("r+"));
        const head = await reader.read(null, 2);
        if (head.len() !== 2 || head[0] !== 0x31 || head[1] !== 0x41) {
            throw new Error("read cursor");
        }
        const absolute = await reader.read(0, 2);
        if (absolute.len() !== 2 || absolute[0] !== 0x31 || absolute[1] !== 0x41) {
            throw new Error("read absolute");
        }
        const rest = await reader.read(null, 2);
        if (rest.len() !== 1 || rest[0] !== 0x43) throw new Error("read rest");
        const eof = await reader.read(null, 2);
        if (eof.len() !== 0) throw new Error("read eof");
        const zero = await reader.read(0, 0);
        if (zero.len() !== 0) throw new Error("read zero");
        const changed = await reader.write("D", 0);
        if (changed !== 1) throw new Error("write zero position");
        const changedRead = await reader.read(0, 1);
        if (changedRead.len() !== 1 || changedRead[0] !== 0x44) {
            throw new Error("read changed");
        }

        const badRead = reader.read(-1, 1);
        try {
            await move(badRead);
            throw new Error("negative read accepted");
        } catch (error) {
            if (!error.message.startsWith("ERR_OUT_OF_RANGE")) throw move(error);
            stdout().write("negative read\n");
        }
        const badTruncate = reader.truncate(-1);
        try {
            await move(badTruncate);
            throw new Error("negative truncate accepted");
        } catch (error) {
            if (!error.message.startsWith("ERR_OUT_OF_RANGE")) throw move(error);
            stdout().write("negative truncate\n");
        }
        await reader.close();
        if (!reader.isClosed()) throw new Error("reader closed");
        stdout().write("write ok\n");
        stdout().write("stat ok\n");
        stdout().write("read ok\n");
        const text = readFileSync(path, "utf8");
        if (text !== "DAC") throw new Error("final text");
        stdout().write(text + "\n");
    } finally {
        if (existsSync(path)) unlinkSync(path);
    }
}
