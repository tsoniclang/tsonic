import { startsWith } from "common:text";
import { Rc } from "common:rc";
import {
    ChildExit, ExecResult, ExecFileBytesResult, SpawnSyncResult,
    ExecFileOptions, ExecFileSyncOptions, SpawnOptions, SpawnSyncOptions,
    exec, execSync, execFile, execFileBytes, execFileSync, execFileSyncBytes, spawn, spawnSync
} from "node:child_process";
import { EventEmitter, once } from "node:events";
import { environment, stdout } from "node:process";

function text(result: ExecResult, expected: string): void {
    if (result.stdout !== expected || result.stderr !== "" || (result.exitCode ?? -1) !== 0 || result.signal !== null) {
        throw new Error("command result");
    }
}

function bytes(result: ExecFileBytesResult, expected: uint32): void {
    if (result.stdout.len() !== expected || result.stderr.len() !== 0 ||
        (result.exitCode ?? -1) !== 0 || result.signal !== null) throw new Error("byte result");
    if (expected === 2 && (result.stdout[0] !== 97 || result.stdout[1] !== 10)) throw new Error("echo bytes");
}

function synchronous(): void {
    text(new ExecResult("a", "", 0, null), "a");
    bytes(new ExecFileBytesResult([97, 10], [], 0, null), 2);
    const recorded = new SpawnSyncResult(123, 2, null, [65], [], null);
    if ((recorded.pid ?? -1) !== 123 || (recorded.status ?? -1) !== 2 || recorded.stdout[0] !== 65) {
        throw new Error("recorded child");
    }
    const options = new ExecFileSyncOptions();
    text(execSync("printf a"), "a");
    text(execSync("printf b", options), "b");
    text(execFileSync("/usr/bin/true"), "");
    text(execFileSync("/usr/bin/true", options), "");
    text(execFileSync("/bin/echo", ["a"]), "a\n");
    bytes(execFileSyncBytes("/usr/bin/true"), 0);
    bytes(execFileSyncBytes("/usr/bin/true", options), 0);
    bytes(execFileSyncBytes("/bin/echo", ["a"], options), 2);
    const child = spawnSync("/usr/bin/true", new SpawnSyncOptions());
    if ((child.status ?? -1) !== 0 || child.signal !== null) throw new Error("spawn status");
}

async function lifecycle(): Task<void> {
    const record = new ChildExit(0, null);
    if ((record.exitCode ?? -1) !== 0 || record.signal !== null) throw new Error("exit record");
    const child = spawn((environment().get("TSONIC_TEST_NODE") ?? ""), new SpawnOptions());
    const opened = child.onSpawn((): void => { stdout().write("spawn\n"); });
    const failed = child.onError((error: Error): void => { throw new Error(error.message); });
    const events = new Rc<EventEmitter<boolean>>(new EventEmitter<boolean>());
    const closing = once(events.value, "close");
    const note = events.clone();
    const closed = child.onClose(move((code: int32 | null, signal: string | null): void => {
        if ((code ?? -1) !== 0 || signal !== null) throw new Error("close status");
        stdout().write("close\n");
        note.value.emit("close", true);
    }));
    child.unref();
    child.ref();
    try {
        child.kill("invalid");
        throw new Error("invalid signal");
    } catch (error) {
        if (!error.message.startsWith("ERR_UNKNOWN_SIGNAL:")) throw move(error);
    }
    const input = child.stdin.clone();
    if (input === null) throw new Error("child input");
    await input.end();
    const stopped = await child.wait();
    if ((stopped.exitCode ?? -1) !== 0 || stopped.signal !== null) throw new Error("exit");
    if (opened.isClosed() || failed.isClosed() || closed.isClosed()) throw new Error("subscription");
    if (!(await move(closing))) throw new Error("missing close");
    closed.close();
    failed.close();
    opened.close();
}

export async function main(): Task<void> {
    synchronous();
    const options = new ExecFileOptions();
    text(await exec("printf a"), "a");
    text(await exec("printf b", options), "b");
    text(await execFile("/usr/bin/true", options), "");
    bytes(await execFileBytes("/usr/bin/true", options), 0);
    bytes(await execFileBytes("/bin/echo", ["a"], options), 2);
    await lifecycle();
}
