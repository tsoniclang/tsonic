import { ReadStream, WriteStream } from "./process/streams";
import { ReadStreamHandle, onSignalNative } from "./process/native";
import { EventSubscription } from "./events";
import { endProgram, endingListener, failureListener, warningListener, removal } from "./events/registry";
import { queueWarning } from "./events/warning";
export { ReadStream, WriteStream } from "./process/streams";
import { signals } from "./os/constants";
import { variable, workingFolder, workerIdentity } from "./system/context";
import {
    CpuUsage, MemoryUsage, ResourceUsage, WarningOptions, validateEnvironmentName, validateEnvironmentValue
} from "./process/values";
import { arch as architecture, platform as systemPlatform } from "./os";
export { CpuUsage, MemoryUsage, ResourceUsage, WarningOptions } from "./process/values";

declare function programArguments(): string[];
declare function onFirstThread(): boolean;
declare function programStatus(): int32 | null;
declare function setProgramStatus(code: int32 | null): void;
declare function processNumber(): int32;

declare function parentNumber(): int32;
declare function userNumber(effective: boolean): uint32;
declare function groupNumber(effective: boolean): uint32;
declare function groupNumbers(): uint32[];
declare function monotonicTime(): int64;
declare function processAge(): float64;
declare function cpuNumbers(thread: boolean): int64[2];
declare function resourceNumbers(): int64[16];
declare function memoryNumbers(): int64[5];
declare function memoryLimit(): int64;
declare function availableBytes(): int64;
declare function executablePath(): string;
declare function changeDirectory(path: string): void;
declare function environmentNames(): string[];
declare function setVariable(name: string, value: string): void;
declare function unsetVariable(name: string): void;
declare function currentTitle(): string;
declare function updateTitle(text: string): void;
declare function abortProgram(): never;
declare function signalProcess(pid: int32, number: int32): boolean;
declare function readMask(): uint32;
declare function writeMask(mask: uint32): uint32;
declare function accountNumber(name: string, user: boolean): uint32;
declare function accountName(number: uint32): string;
declare function setNumber(user: boolean, effective: boolean, number: uint32): void;
declare function setSupplementary(groups: uint32[]): void;
declare function initializeGroups(user: string, group: uint32): void;

export function stdin(): ReadStream { return new ReadStream(new ReadStreamHandle()); }

export function argv(): string[] { return programArguments(); }

export function cwd(): string { return workingFolder(); }

function usable(name: string): boolean {
    validateEnvironmentName(name);
    return !name.isEmpty && !name.contains("=");
}

export function env(name: string): string | null { return usable(name) ? variable(name) : null; }

class ProcessEnvHandle {
    constructor() {}
}

export class ProcessEnv {
    constructor(handle: owned<ProcessEnvHandle>) {}

    get(name: string): string | null { return env(name); }
    has(name: string): boolean { return env(name) !== null; }

    set(name: string, value: string): void {
        validateEnvironmentValue(value);
        if (usable(name)) setVariable(name, value);
    }

    unset(name: string): void {
        if (usable(name)) unsetVariable(name);
    }

    names(): string[] { return environmentNames(); }
}

export function environment(): ProcessEnv { return new ProcessEnv(new ProcessEnvHandle()); }

export function exit(code: int32): never {
    if (!onFirstThread() || workerIdentity() !== 0) {
        throw new Error("ERR_WORKER_UNSUPPORTED_OPERATION: Only the first thread of the program can end it");
    }
    endProgram(code);
}

export function pid(): int32 { return processNumber(); }

export function platform(): string { return systemPlatform(); }

export function stderr(): WriteStream { return new WriteStream(true); }

export function stdout(): WriteStream { return new WriteStream(false); }

export function exitCode(): int32 | null { return programStatus(); }

export function setExitCode(code: int32 | null): void { setProgramStatus(code); }

const interfaceVersion = "26.13.1";

export function version(): string { return "v" + interfaceVersion; }

export function versions(): Map<string, string> {
    let result = new Map<string, string>();
    result.set("node", interfaceVersion);
    return move(result);
}

export function release(): string { return "node"; }

export function execArgv(): string[] { return []; }
export function execPath(): string { return executablePath(); }
export function chdir(directory: string): void { changeDirectory(directory); }
export function ppid(): int32 { return parentNumber(); }
export function arch(): string { return architecture(); }
export function title(): string { return currentTitle(); }
export function setTitle(title: string): void { updateTitle(title); }
export function uptime(): float64 { return processAge(); }
export function hrtime(): int64 { return monotonicTime(); }

export function memoryUsage(): MemoryUsage {
    const values = memoryNumbers();
    return new MemoryUsage(values[0], values[1], values[2], values[3], values[4]);
}

function times(thread: boolean, user: int64, system: int64): CpuUsage {
    if (user < 0 || system < 0) {
        throw new Error("ERR_INVALID_ARG_VALUE: Invalid previous CPU time");
    }
    const now = cpuNumbers(thread);
    return new CpuUsage(now[0] - user, now[1] - system);
}

export function cpuUsage(): CpuUsage { return times(false, 0, 0); }
export function cpuUsage(previous: CpuUsage): CpuUsage { return times(false, previous.user, previous.system); }
export function threadCpuUsage(): CpuUsage { return times(true, 0, 0); }
export function threadCpuUsage(previous: CpuUsage): CpuUsage { return times(true, previous.user, previous.system); }

export function resourceUsage(): ResourceUsage {
    const v = resourceNumbers();
    return new ResourceUsage(v[0], v[1], v[2], v[3], v[4], v[5], v[6], v[7],
        v[8], v[9], v[10], v[11], v[12], v[13], v[14], v[15]);
}

export function availableMemory(): int64 { return availableBytes(); }
export function constrainedMemory(): int64 { return memoryLimit(); }

export function emitWarning(warning: string): void { queueWarning(warning, "Warning", null, null); }
export function emitWarning(warning: string, type: string): void { queueWarning(warning, type.isEmpty ? "Warning" : type, null, null); }
export function emitWarning(warning: string, type: string, code: string): void { queueWarning(warning, type.isEmpty ? "Warning" : type, code, null); }

export function emitWarning(warning: string, options: WarningOptions): void {
    queueWarning(warning, (options.type ?? "").isEmpty ? "Warning" : options.type ?? "Warning", options.code, options.detail);
}

export function emitWarning(warning: Error): void { queueWarning(warning.message, "Error", null, null); }

export function emitWarning(warning: Error, options: WarningOptions): void {
    queueWarning(warning.message, "Error", null, null);
}

export function abort(): never {
    if (!onFirstThread() || workerIdentity() !== 0) {
        throw new Error("ERR_WORKER_UNSUPPORTED_OPERATION: Only the first thread of the program can abort it");
    }
    abortProgram();
}

export function getuid(): uint32 { return userNumber(false); }
export function geteuid(): uint32 { return userNumber(true); }
export function getgid(): uint32 { return groupNumber(false); }
export function getegid(): uint32 { return groupNumber(true); }
export function getgroups(): uint32[] { return groupNumbers(); }

function credentialChange(): void {
    if (!onFirstThread() || workerIdentity() !== 0) {
        throw new Error("ERR_WORKER_UNSUPPORTED_OPERATION: Only the main program may change credentials");
    }
}

export function setuid(id: uint32): void { credentialChange(); setNumber(true, false, id); }
export function setuid(user: string): void { credentialChange(); setuid(accountNumber(user, true)); }
export function seteuid(id: uint32): void { credentialChange(); setNumber(true, true, id); }
export function seteuid(user: string): void { credentialChange(); seteuid(accountNumber(user, true)); }
export function setgid(id: uint32): void { credentialChange(); setNumber(false, false, id); }
export function setgid(group: string): void { credentialChange(); setgid(accountNumber(group, false)); }
export function setegid(id: uint32): void { credentialChange(); setNumber(false, true, id); }
export function setegid(group: string): void { credentialChange(); setegid(accountNumber(group, false)); }

export function setgroups(groups: uint32[]): void { credentialChange(); setSupplementary(groups); }

export function setgroups(groups: string[]): void {
    credentialChange();
    let ids: uint32[] = [];
    ids.reserve(groups.count);
    for (const name of groups) ids.add(accountNumber(name, false));
    setSupplementary(ids);
}

export function initgroups(user: string, extraGroup: uint32): void { credentialChange(); initializeGroups(user, extraGroup); }
export function initgroups(user: string, extraGroup: string): void { credentialChange(); initializeGroups(user, accountNumber(extraGroup, false)); }
export function initgroups(user: uint32, extraGroup: uint32): void { credentialChange(); initializeGroups(accountName(user), extraGroup); }
export function initgroups(user: uint32, extraGroup: string): void {
    credentialChange();
    initializeGroups(accountName(user), accountNumber(extraGroup, false));
}

export function umask(): uint32 { return readMask(); }
export function umask(mask: uint32): uint32 { return writeMask(mask); }

export function kill(pid: int32, signal: string): boolean {
    const number = signals().get(signal);
    if (number === null) throw new Error("ERR_UNKNOWN_SIGNAL: Unknown signal: " + signal);
    return signalProcess(pid, number);
}

export function onWarning(
    listener: owned<(warning: Error, type: string, code: string | null, detail: string | null) => void>
): origins<EventSubscription, listener> {
    const ticket = warningListener(move((text: string, name: string, code: string | null, detail: string | null): void => {
        listener(new Error(text), name, code, detail);
    }));
    return new EventSubscription(removal(ticket));
}

export function onExit(listener: owned<(code: int32) => void>): origins<EventSubscription, listener> {
    const ticket = endingListener(false, move(listener));
    return new EventSubscription(removal(ticket));
}

export function onBeforeExit(listener: owned<(code: int32) => void>): origins<EventSubscription, listener> {
    const ticket = endingListener(true, move(listener));
    return new EventSubscription(removal(ticket));
}

export function onUncaughtException(
    listener: owned<(message: string, code: string) => void>
): origins<EventSubscription, listener> {
    const ticket = failureListener(false, move((text: string, name: string, code: string | null, detail: string | null): void => {
        listener(text, code ?? "");
    }));
    return new EventSubscription(removal(ticket));
}

export function onUnhandledRejection(
    listener: owned<(message: string) => void>
): origins<EventSubscription, listener> {
    const ticket = failureListener(true, move((text: string, name: string, code: string | null, detail: string | null): void => {
        listener(text);
    }));
    return new EventSubscription(removal(ticket));
}

export function onSignal(
    signal: string,
    listener: owned<() => void>
): origins<EventSubscription, listener> {
    return new EventSubscription(onSignalNative(signal, move(listener)));
}
