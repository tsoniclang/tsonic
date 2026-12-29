import { startsWith } from "common:text";
import { TextEncoder } from "node:util";
import { Buffer } from "node:buffer";
import { chmodSync, OpenOptions, openSync, unlinkSync, writeFileSync } from "node:fs";
import { chmod, open } from "node:fs/promises";
import { setTimeout } from "node:timers/promises";
import { pbkdf2Sync, randomBytes } from "node:crypto";
import { stdout } from "node:process";

async function files(path: string): Task<void> {
    writeFileSync(path, "data");
    try {
        await permissions(path);
        let badMode = new OpenOptions("w");
        badMode.mode = 2147483648;
        try {
            openSync(path, badMode);
            throw new Error("bad mode sync accepted");
        } catch (error) {
            if (!error.message.startsWith("ERR_OUT_OF_RANGE")) {
                throw move(error);
            }
            stdout().write("invalid mode sync\n");
        }
        const badModeTask = open(path, badMode);
        try {
            await move(badModeTask);
            throw new Error("bad mode task accepted");
        } catch (error) {
            if (!error.message.startsWith("ERR_OUT_OF_RANGE")) {
                throw move(error);
            }
            stdout().write("invalid mode task\n");
        }

        const reader = await open(path);
        const hugeRead = reader.read(9007199254740992, 1);
        try {
            await move(hugeRead);
            throw new Error("huge read accepted");
        } catch (error) {
            if (!error.message.startsWith("ERR_OUT_OF_RANGE")) {
                throw move(error);
            }
            stdout().write("huge read\n");
        }
        await reader.close();
    } finally {
        unlinkSync(path);
    }
}

async function permissions(path: string): Task<void> {
    try {
        chmodSync(path, 2147483648);
        throw new Error("sync mode");
    } catch (error) {
        if (!error.message.startsWith("ERR_OUT_OF_RANGE")) {
            throw move(error);
        }
    }
    const invalid = chmod(path, 2147483648);
    try {
        await move(invalid);
        throw new Error("mode");
    } catch (error) {
        if (!error.message.startsWith("ERR_OUT_OF_RANGE")) {
            throw move(error);
        }
    }
}

function sizes(): void {
    const bytes: uint8[] = [1];
    try {
        pbkdf2Sync(bytes, bytes, 1, 2147483648, "sha256");
        throw new Error("accepted pbkdf2Sync");
    } catch (error) {
        if (!error.message.startsWith("ERR_OUT_OF_RANGE:")) {
            throw move(error);
        }
    }
    try {
        randomBytes(2147483648);
        stdout().write("not thrown\n");
    } catch (error) {
        if (error.message.startsWith("ERR_OUT_OF_RANGE: ")) {
            stdout().write("true\n");
        } else {
            stdout().write("false\n");
        }
    }
}

function encodings(): void {
    const expected: uint8[] = [61, 0];
    const pair: uint8[] = [61, 216, 0, 222];
    if (!Buffer.equals(Buffer.from("😀", "ascii"), expected)) {
        throw new Error("ascii bytes");
    }
    if (!Buffer.equals(Buffer.from("😀", "latin1"), expected)) {
        throw new Error("latin1 bytes");
    }
    if (!Buffer.equals(Buffer.from("😀", "utf16le"), pair)) {
        throw new Error("utf16le bytes");
    }
    if (Buffer.byteLength("😀", "ascii") !== 2) {
        throw new Error("ascii length");
    }
    if (Buffer.byteLength("😀", "latin1") !== 2) {
        throw new Error("latin1 length");
    }
    if (Buffer.byteLength("😀", "utf16le") !== 4) {
        throw new Error("utf16le length");
    }
}

export async function main(): Task<void> {
    const encoder = new TextEncoder();
    let target: uint8[] = [7, 8, 9, 10, 11, 12, 13];
    const short = encoder.encodeInto("a😀b", target.slice(1, 5));
    if (short.read !== 1 || short.written !== 1 || target[2] !== 9) {
        throw new Error("split scalar");
    }
    const exact = encoder.encodeInto("a😀b", target.slice(1, 6));
    if (exact.read !== 3 || exact.written !== 5 || target[0] !== 7 || target[5] !== 128 || target[6] !== 13) {
        throw new Error("UTF-16 count");
    }
    if (encoder.encodeInto("a", target.slice(1, 1)).written !== 0) {
        throw new Error("empty");
    }
    encodings();
    sizes();
    const path = "numbers.txt";
    await files(path);
    const pending = setTimeout(2147483648);
    await move(pending);
    stdout().write("short delay\n");
}
