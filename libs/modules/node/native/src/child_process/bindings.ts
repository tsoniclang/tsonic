import { toUppercase } from "common:text";
import { signals } from "../os/constants";
import { completionError } from "common:process/arguments";
import { setTimeout, Timer } from "js:timers";
import type { NativeOptions, NativeExecFileOutcome, NativeSpawnSyncOutcome } from "./native";
import {
    NativeChild,
    NativePlan,
    prepare,
    configure,
    useEnvironment,
    startChild,
    problem,
    processId,
    status,
    expired,
    childReady,
    waitStatus,
    closeInput,
    outputReady,
    readOutput,
    collect,
    collectSync,
} from "./system";

export type ChildProcessHandle = { child: NativeChild; timeout: uint32 };

function argumentsOf(file: string, args: Slice<string>, options: NativeOptions): NativePlan {
    const shell = options.shell;
    let executable = "";
    if (is<string>(shell)) {
        executable = shell;
    } else if (shell ?? false) {
        executable = "/bin/sh";
    }
    if (executable === "") {
        return prepare(file, args, options.cwd);
    }
    let command = file;
    for (const arg of args) {
        command += " " + arg;
    }
    return prepare(executable, ["-c", command], options.cwd);
}

function environment(plan: mut<NativePlan>, options: NativeOptions): void {
    if (options.env === null) {
        return;
    }
    let entries: string[] = [];
    entries.reserve(options.env.len());
    for (const pair of options.env) {
        entries.push(pair.name + "=" + pair.value);
    }
    useEnvironment(plan, move(entries));
}

export function signalNumber(name: string): int32 {
    const numbers = signals();
    const number = numbers.get(name.toUppercase());
    if (number === null) {
        throw new Error("ERR_UNKNOWN_SIGNAL: Unknown signal: " + name);
    }
    return number;
}

export function exitCodeOf(handle: NativeChild): int32 | null {
    const value = status(handle);
    if (value === null || value < 0) {
        return null;
    }
    return value;
}

export function exitSignalOf(handle: NativeChild): string | null {
    const value = status(handle);
    if (value === null || value >= 0) {
        return null;
    }
    for (const entry of signals()) {
        if (entry.value === -value) {
            return entry.key;
        }
    }
    return null;
}

export function spawnProcess(file: string, args: Slice<string>, options: NativeOptions): ChildProcessHandle {
    return launch(argumentsOf(file, args, options), options);
}

function launch(plan: owned<NativePlan>, options: NativeOptions): ChildProcessHandle {
    configure(
        plan,
        options.stdin ?? "pipe",
        options.stdout ?? "pipe",
        options.stderr ?? "pipe",
        options.detached ?? false,
    );
    environment(plan, options);
    const signal = options.killSignal === null ? 15 : signalNumber(options.killSignal);
    const child = startChild(move(plan), options.maxBuffer ?? 1048576, signal);
    return { child: move(child), timeout: options.timeout ?? 0 };
}

export function spawnSyncProcess(
    file: string,
    args: Slice<string>,
    options: NativeOptions,
    input: uint8[] | null,
): NativeSpawnSyncOutcome {
    let plan: NativePlan;
    try {
        plan = argumentsOf(file, args, options);
    } catch {
        // Only an empty executable or an embedded NUL can fail argument conversion.
        return { pid: null, status: null, signal: null, stdout: [], stderr: [], errorCode: "ERR_INVALID_ARG_VALUE" };
    }
    const handle = launch(move(plan), options);
    const child = handle.child.clone();
    if (input === null) {
        collectSync(child, [], handle.timeout);
    } else {
        collectSync(child, input, handle.timeout);
    }
    return {
        pid: processId(child),
        status: exitCodeOf(child),
        signal: exitSignalOf(child),
        stdout: collect(child, 1),
        stderr: collect(child, 2),
        errorCode: problem(child),
    };
}

function deadline(child: NativeChild, timeout: uint32): Timer | null {
    if (timeout === 0) {
        return null;
    }
    const target = child.clone();
    return setTimeout(
        move((): void => {
            expired(target);
        }),
        timeout,
    );
}

export async function reap(child: owned<NativeChild>, timeout: uint32): Task<void> {
    const alarm = deadline(child, timeout);
    try {
        await childReady(child);
        waitStatus(child);
    } finally {
        if (alarm !== null) {
            alarm.cancel();
        }
    }
}

async function readAll(child: owned<NativeChild>, index: int32): Task<void> {
    while (!readOutput(child, index)) {
        await outputReady(child, index);
    }
}

export async function execFileNative(
    file: string,
    args: owned<string[]>,
    options: NativeOptions,
): Task<NativeExecFileOutcome> {
    const handle = spawnProcess(file, args, options);
    const child = handle.child.clone();
    completionError(problem(child));
    closeInput(child);
    const alarm = deadline(child, handle.timeout);
    try {
        const done = reap(child.clone(), 0);
        const output = readAll(child.clone(), 1);
        const errors = readAll(child.clone(), 2);
        await move(output);
        await move(errors);
        await move(done);
    } finally {
        if (alarm !== null) {
            alarm.cancel();
        }
    }
    completionError(problem(child));
    return {
        exitCode: exitCodeOf(child),
        signal: exitSignalOf(child),
        stdout: collect(child, 1),
        stderr: collect(child, 2),
    };
}
