import { signals } from "../os/constants";
import { variable } from "../system/context";
import { watchSource } from "../events/transport";
import { setTimeout, Timeout } from "../timers";
import { Waiters } from "../streams/wait";
import type { NativeOptions, NativeExecFileOutcome, NativeSpawnSyncOutcome } from "./native";
import {
    NativeChild, NativePlan, prepare, configure, useEnvironment, startChild, problem,
    processId, status, expired, childReady, waitStatus, closeInput, outputReady,
    readOutput, collect, collectSync
} from "./system";

export type ChildProcessHandle = { child: NativeChild, timeout: uint32 };

function argumentsOf(file: string, args: Slice<string>, options: NativeOptions): NativePlan {
    const shell = options.shell;
    let executable = "";
    if (is<string>(shell)) executable = shell;
    else if (shell ?? false) executable = "/bin/sh";
    if (executable === "") return prepare(file, args, options.cwd);
    let command = file;
    for (const arg of args) command += " " + arg;
    return prepare(executable, ["-c", command], options.cwd);
}

function environment(plan: NativePlan, options: NativeOptions): string {
    const fallback = "/bin:/usr/bin";
    if (options.env === null) return variable("PATH") ?? fallback;
    let entries: string[] = [];
    entries.reserve(options.env.count);
    let path = fallback;
    for (const pair of options.env) {
        entries.add(pair.name + "=" + pair.value);
        if (pair.name === "PATH") path = pair.value;
    }
    useEnvironment(plan, entries);
    return path;
}

export function signalNumber(name: string): int32 {
    const number = signals().get(name.upper());
    if (number === null) throw new Error("ERR_UNKNOWN_SIGNAL: Unknown signal: " + name);
    return number;
}

export function exitCodeOf(handle: NativeChild): int32 | null {
    const value = status(handle);
    if (value === null || value < 0) return null;
    return value;
}

export function exitSignalOf(handle: NativeChild): string | null {
    const value = status(handle);
    if (value === null || value >= 0) return null;
    for (const entry of signals()) {
        if (entry.value === -value) return entry.key;
    }
    return null;
}

export function spawnProcess(file: string, args: Slice<string>, options: NativeOptions): ChildProcessHandle {
    return launch(argumentsOf(file, args, options), options);
}

function launch(plan: NativePlan, options: NativeOptions): ChildProcessHandle {
    configure(plan, options.stdin ?? "pipe", options.stdout ?? "pipe", options.stderr ?? "pipe", options.detached ?? false);
    const path = environment(plan, options);
    const signal = options.killSignal === null ? 15 : signalNumber(options.killSignal);
    const child = startChild(plan, path, options.maxBuffer ?? 1048576, signal);
    return { child, timeout: options.timeout ?? 0 };
}

export function spawnSyncProcess(
    file: string, args: Slice<string>, options: NativeOptions, input: uint8[] | null
): NativeSpawnSyncOutcome {
    let plan: NativePlan;
    try {
        plan = argumentsOf(file, args, options);
    } catch {
        // Only an empty executable or an embedded NUL can fail argument conversion.
        return { pid: null, status: null, signal: null, stdout: [], stderr: [], errorCode: "ERR_INVALID_ARG_VALUE" };
    }
    const handle = launch(plan, options);
    const child = handle.child;
    if (input === null) collectSync(child, [], handle.timeout);
    else collectSync(child, input, handle.timeout);
    return {
        pid: processId(child), status: exitCodeOf(child), signal: exitSignalOf(child),
        stdout: collect(child, 1), stderr: collect(child, 2), errorCode: problem(child)
    };
}

function deadline(child: NativeChild, timeout: uint32): Timeout | null {
    if (timeout === 0) return null;
    return setTimeout(move((): void => { expired(child); }), timeout);
}

export async function reap(child: NativeChild, timeout: uint32): Task<void> {
    const alarm = deadline(child, timeout);
    try {
        await childReady(child);
        waitStatus(child);
    } finally {
        if (alarm !== null) alarm.close();
    }
}

async function readAll(child: NativeChild, index: int32): Task<void> {
    while (!readOutput(child, index)) await outputReady(child, index);
}

async function watch(child: NativeChild, wait: owned<Waiters>): Task<void> {
    try { await reap(child, 0); }
    finally { wait.wake(); }
}

export async function execFileNative(
    file: string, args: owned<string[]>, options: NativeOptions
): Task<NativeExecFileOutcome> {
    const handle = spawnProcess(file, args, options);
    const child = handle.child;
    const error = problem(child);
    if (error !== null) throw new Error(error + ": Child process failed");
    closeInput(child);
    const wait = new Waiters();
    const done = wait.next();
    const alarm = deadline(child, handle.timeout);
    try {
        watchSource(watch(child, copy(wait)));
        const output = readAll(child, 1);
        const errors = readAll(child, 2);
        await move(output);
        await move(errors);
        await move(done);
    } finally {
        if (alarm !== null) alarm.close();
    }
    if (problem(child) !== null) throw new Error("ERR_CHILD_PROCESS_STDIO_MAXBUFFER: Maximum buffer exceeded");
    return {
        exitCode: exitCodeOf(child), signal: exitSignalOf(child),
        stdout: collect(child, 1), stderr: collect(child, 2)
    };
}
