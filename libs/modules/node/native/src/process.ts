import { Map } from "common:collections";
import { isEmpty } from "common:text";
import { mainProgramThread } from "common:process/current";
import {
    cpuNumbers,
    resourceNumbers,
    processAge,
    residentBytes,
    memoryLimit,
    availableBytes,
} from "common:process/observations";
export {
    argv,
    pid,
    ppid,
    execPath,
    chdir,
    title,
    setTitle,
    hrtime,
    abort,
    getuid,
    geteuid,
    getgid,
    getegid,
    getgroups,
    setuid,
    seteuid,
    setgid,
    setegid,
    setgroups,
    initgroups,
    umask,
    kill,
} from "common:process/current";
export { programStatus as exitCode, setProgramStatus as setExitCode } from "common:process/status";
export { workingFolder as cwd } from "common:process/context";
import { variable as env, change, snapshot } from "common:process/context";
import { ReadStream, WriteStream } from "./process/streams";
import { ReadStreamHandle, onSignalNative } from "./process/native";
import { EventSubscription } from "./events";
import { endProgram } from "common:process/status";
import { eventOwner, endingListener, failureListener, warningListener, removal } from "./events/registry";
import { queueWarning } from "./events/warning";
export { ReadStream, WriteStream } from "./process/streams";
import { arch as architecture } from "common:process/machine";
import { platformName as systemPlatform } from "./system/host";
import { CpuUsage, ResourceUsage, WarningOptions } from "./process/values";
export { CpuUsage, ResourceUsage, WarningOptions } from "./process/values";

export function stdin(): ReadStream {
    return new ReadStream(new ReadStreamHandle());
}

class ProcessEnvHandle {
    constructor() {}
}

export class ProcessEnv {
    constructor(handle: owned<ProcessEnvHandle>) {}

    get(name: string): string | null {
        return env(name);
    }
    has(name: string): boolean {
        return env(name) !== null;
    }

    set(name: string, value: string): void {
        change(name, value);
    }

    unset(name: string): void {
        change(name, null);
    }

    names(): string[] {
        return snapshot(true);
    }
}

export function environment(): ProcessEnv {
    return new ProcessEnv(new ProcessEnvHandle());
}

export function exit(code: int32): never {
    if (!mainProgramThread()) {
        throw new Error("ERR_WORKER_UNSUPPORTED_OPERATION: Only the first thread of the program can end it");
    }
    endProgram(eventOwner(), code);
}

export function platform(): string {
    return systemPlatform();
}

export function stderr(): WriteStream {
    return new WriteStream(true);
}

export function stdout(): WriteStream {
    return new WriteStream(false);
}

const interfaceVersion = "26.13.1";

export function version(): string {
    return "v" + interfaceVersion;
}

export function versions(): Map<string, string> {
    let result = new Map<string, string>();
    result.set("node", interfaceVersion);
    return move(result);
}

export function release(): string {
    return "node";
}

export function execArgv(): string[] {
    return [];
}
export function arch(): string {
    return architecture();
}
export function uptime(): float64 {
    return processAge();
}
export class memoryUsage {
    private constructor() {}
    static rss(): int64 {
        return residentBytes();
    }
}

function times(thread: boolean, user: int64, system: int64): CpuUsage {
    if (user < 0 || system < 0) {
        throw new Error("ERR_INVALID_ARG_VALUE: Invalid previous CPU time");
    }
    const now = cpuNumbers(thread);
    return new CpuUsage(now[0] - user, now[1] - system);
}

export function cpuUsage(): CpuUsage {
    return times(false, 0, 0);
}
export function cpuUsage(previous: CpuUsage): CpuUsage {
    return times(false, previous.user, previous.system);
}
export function threadCpuUsage(): CpuUsage {
    return times(true, 0, 0);
}
export function threadCpuUsage(previous: CpuUsage): CpuUsage {
    return times(true, previous.user, previous.system);
}

export function resourceUsage(): ResourceUsage {
    const v = resourceNumbers();
    return new ResourceUsage(
        v[0],
        v[1],
        v[2],
        v[3],
        v[4],
        v[5],
        v[6],
        v[7],
        v[8],
        v[9],
        v[10],
        v[11],
        v[12],
        v[13],
        v[14],
        v[15],
    );
}

export function availableMemory(): int64 {
    return availableBytes();
}
export function constrainedMemory(): int64 {
    return memoryLimit();
}

export function emitWarning(warning: string): void {
    queueWarning(warning, "Warning", null, null);
}
export function emitWarning(warning: string, type: string): void {
    queueWarning(warning, type.isEmpty() ? "Warning" : type, null, null);
}
export function emitWarning(warning: string, type: string, code: string): void {
    queueWarning(warning, type.isEmpty() ? "Warning" : type, code, null);
}

export function emitWarning(warning: string, options: WarningOptions): void {
    queueWarning(
        warning,
        (options.type ?? "").isEmpty() ? "Warning" : (options.type ?? "Warning"),
        options.code,
        options.detail,
    );
}

export function emitWarning(warning: Error): void {
    queueWarning(warning.message, "Error", null, null);
}

export function emitWarning(warning: Error, options: WarningOptions): void {
    queueWarning(warning.message, "Error", null, null);
}

export function onWarning(
    listener: owned<(warning: Error, type: string, code: string | null, detail: string | null) => void>,
): origins<EventSubscription, listener> {
    const ticket = warningListener(
        move((text: string, name: string, code: string | null, detail: string | null): void => {
            listener(new Error(text), name, code, detail);
        }),
    );
    return new EventSubscription(removal(move(ticket)));
}

export function onExit(listener: owned<(code: int32) => void>): origins<EventSubscription, listener> {
    const ticket = endingListener(false, move(listener));
    return new EventSubscription(removal(move(ticket)));
}

export function onBeforeExit(listener: owned<(code: int32) => void>): origins<EventSubscription, listener> {
    const ticket = endingListener(true, move(listener));
    return new EventSubscription(removal(move(ticket)));
}

export function onUncaughtException(
    listener: owned<(message: string, code: string) => void>,
): origins<EventSubscription, listener> {
    const ticket = failureListener(
        false,
        move((text: string, name: string, code: string | null, detail: string | null): void => {
            listener(text, code ?? "");
        }),
    );
    return new EventSubscription(removal(move(ticket)));
}

export function onUnhandledRejection(listener: owned<(message: string) => void>): origins<EventSubscription, listener> {
    const ticket = failureListener(
        true,
        move((text: string, name: string, code: string | null, detail: string | null): void => {
            listener(text);
        }),
    );
    return new EventSubscription(removal(move(ticket)));
}

export function onSignal(signal: string, listener: owned<() => void>): origins<EventSubscription, listener> {
    return new EventSubscription(onSignalNative(signal, move(listener)));
}
