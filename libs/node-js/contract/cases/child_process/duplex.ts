import { startsWith } from "common:text";
import { Map } from "common:collections";
import { Rc } from "common:rc";
import { execFile, spawn, SpawnOptions, spawnSync, ExecFileOptions, SpawnSyncOptions } from "node:child_process";
import { cwd, onUncaughtException, stdout } from "node:process";
import { EventEmitter, once } from "node:events";
import { writeFileSync } from "node:fs";

function fullPipes(): void {
    let options = new SpawnSyncOptions();
    let input: uint8[] = [];
    for (let i: uint32 = 0; i < 262144; i += 1) input.push(65);
    options.input = move(input);
    const command = "head -c 131072 /dev/zero >&2; head -c 131072 /dev/zero; /bin/cat";
    const answer = spawnSync("/bin/sh", ["-c", command], options);
    if ((answer.status ?? -1) !== 0 || answer.errorCode !== null) throw new Error("pipe status");
    if (answer.stdout.len() !== 393216 || answer.stderr.len() !== 131072) throw new Error("pipe counts");
    if (answer.stdout[131071] !== 0 || answer.stdout[131072] !== 65 || answer.stdout[393215] !== 65) {
        throw new Error("pipe order");
    }
}

async function throwingListener(): Task<void> {
    const events = new Rc<EventEmitter<string>>(new EventEmitter<string>());
    const notify = events.clone();
    const caught = once(events.value, "caught");
    const listener = onUncaughtException(move((message: string, code: string): void => {
        notify.value.emit("caught", message);
    }));
    const child = spawn("/bin/sh", ["-c", "exit 3"]);
    const exited = child.onExit((code: int32 | null, signal: string | null): void => {
        throw new Error("exit listener");
    });
    const status = await child.wait();
    const message = await move(caught);
    if ((status.exitCode ?? -1) !== 3 || message !== "exit listener") {
        throw new Error("listener masked exit");
    }
    listener.close();
}

async function firstReadAfterClose(): Task<void> {
    const child = spawn("/usr/bin/printf", ["ready"]);
    const events = new Rc<EventEmitter<boolean>>(new EventEmitter<boolean>());
    const closing = once(events.value, "close");
    const notify = events.clone();
    const closed = child.onClose(move((code: int32 | null, signal: string | null): void => {
        notify.value.emit("close", (code ?? -1) === 0);
    }));
    if (!(await move(closing))) throw new Error("late close");
    const output = child.stdout.clone();
    if (output === null || (await output.read()) !== null) throw new Error("late EOF");
}

async function delayedEOF(): Task<void> {
    const child = spawn("/bin/sh", ["-c", "mkfifo unblock || exit 1; cat < unblock &"]);
    const output = child.stdout.clone();
    if (output === null) throw new Error("missing stdout");
    const events = new Rc<EventEmitter<boolean>>(new EventEmitter<boolean>());
    const closing = once(events.value, "close");
    const notify = events.clone();
    const closed = child.onClose(move((code: int32 | null, signal: string | null): void => {
        notify.value.emit("close", (code ?? -1) === 0);
    }));
    const reading = output.read();
    const status = await child.wait();
    if ((status.exitCode ?? -1) !== 0 || events.value.listenerCount("close") !== 1) {
        throw new Error("exit closed a live pipe");
    }
    writeFileSync("unblock", "a");
    const bytes = await move(reading);
    if (bytes === null || bytes.len() !== 1 || bytes[0] !== 97) throw new Error("delayed byte");
    const end = await output.read();
    const clean = await move(closing);
    if (end !== null || !clean) throw new Error("delayed EOF");
}

export async function main(): Task<void> {
    await throwingListener();
    await firstReadAfterClose();
    await delayedEOF();
    fullPipes();
    let limited = new SpawnOptions();
    limited.timeout = 150;
    const writer = spawn("dd", ["if=/dev/zero", "bs=4096", "count=256"], limited);
    const stopped = await writer.wait();
    if (!writer.killed() || (stopped.signal ?? "") !== "SIGTERM") {
        throw new Error("blocked writer timeout: " + (stopped.signal ?? "no signal"));
    }
    const direct = await execFile("/usr/bin/printf", ["%s", "a b;*"]);
    if (direct.stdout !== "a b;*") throw new Error("argument boundaries");
    let settings = new ExecFileOptions();
    let entries = new Map<string, string>();
    entries.set("PATH", "/usr/bin:/bin");
    entries.set("CHECK", "value");
    settings.env = move(entries);
    const directory = cwd() + "/src";
    settings.cwd = directory;
    const answer = await execFile("sh", ["-c", "printf '%s/%s' \"$PWD\" \"$CHECK\""], settings);
    if (answer.stdout !== directory + "/value") throw new Error("PATH or cwd");
    settings.maxBuffer = 3;
    try {
        await execFile("/bin/sh", ["-c", "printf failure >&2"], settings);
        throw new Error("missing stderr overflow");
    } catch (error) {
        if (!error.message.startsWith("ERR_CHILD_PROCESS_STDIO_MAXBUFFER:")) throw move(error);
    }
    stdout().write("child pipes passed\n");
}
