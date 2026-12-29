import { startsWith } from "common:text";
import { Rc } from "common:rc";
import {
    FileHandle,
    existsSync,
    OpenOptions,
    readdirSync,
    readlinkSync,
    realpathSync,
    StatOptions,
    cpSync,
    statSync,
    symlinkSync,
    writeFileSync,
} from "node:fs";
import { stdout } from "node:process";
import { open } from "node:fs/promises";
import { EventEmitter, once } from "node:events";
import { setImmediate as turn } from "node:timers/promises";

function isOpen(path: string): boolean {
    for (const fd of readdirSync("/proc/self/fd")) {
        try {
            if (readlinkSync("/proc/self/fd/" + fd) === path) {
                return true;
            }
        } catch (error) {
            if (!error.message.startsWith("ENOENT:")) {
                throw move(error);
            }
        }
    }
    return false;
}

async function acquire(path: string, events: owned<Rc<EventEmitter<string>>>): Task<FileHandle> {
    const file = await open(path, new OpenOptions("r"));
    if (!isOpen(path)) {
        throw new Error("missing open descriptor");
    }
    events.value.emit("open", "opened");
    return move(file);
}

function fail(): void {
    throw new Error("original failure");
}

async function lose(path: string, events: owned<Rc<EventEmitter<string>>>, settled: boolean): Task<void> {
    const ready = settled ? once(events.value, "open") : null;
    const pending = acquire(path, move(events));
    if (ready !== null) {
        await move(ready);
        await turn();
        if (!isOpen(path)) {
            throw new Error("settled before release");
        }
    }
    fail();
    const file = await move(pending);
    await file.close();
}

async function release(path: string, settled: boolean): Task<void> {
    const events = new Rc<EventEmitter<string>>(new EventEmitter<string>());
    const done = once(events.value, "open");
    try {
        await lose(path, events.clone(), settled);
    } catch (error) {
        if (error.message !== "original failure") {
            throw move(error);
        }
    }
    if ((await move(done)) !== "opened") {
        throw new Error("missing completion");
    }
    await turn();
    if (isOpen(path)) {
        throw new Error("descriptor retained");
    }
}

export async function main(): Task<void> {
    writeFileSync("entry", "body");
    let options = new StatOptions();
    options.throwIfNoEntry = false;
    symlinkSync("absent", "link");
    if (statSync("entry/child", options) !== null) {
        throw new Error("statSync wrong parent");
    }
    try {
        cpSync("link", "copy");
        throw new Error("copied missing target");
    } catch (error) {
        if (!error.message.startsWith("ENOENT")) {
            throw move(error);
        }
    }
    if (existsSync("/proc/self/fd")) {
        const path = realpathSync("entry");
        await release(path, false);
        await release(path, true);
    }
    stdout().write("native file rules\n");
}
