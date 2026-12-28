import {
    abort as nodeAbort,
    arch as nodeArch,
    argv as nodeArgv,
    chdir as nodeChdir,
    cwd as nodeCwd,
    execArgv as nodeExecArgv,
    execPath as nodeExecPath,
    exit as nodeExit,
    pid as nodePid,
    platform as nodePlatform,
    ppid as nodePpid,
    uptime as nodeUptime,
    version as nodeVersion
} from "process";
import { isMainThread as nodeIsMainThread } from "worker_threads";
import { validateSignal } from "./process/events";
import { EventSubscription } from "./events";
import {
    CpuUsage,
    MemoryUsage,
    ResourceUsage,
    WarningOptions,
    validateEnvironmentName,
    validateEnvironmentValue
} from "./process/values";
import { toInt32Value, toUint32Value, toSignedInt64, toNonNegativeInt64 } from "./process/native";
import type { CpuSnapshot } from "./process/native";
import {
    ProcessEnvHandle,
    ReadStreamHandle,
    processReleaseName,
    hrtimeNanoseconds,
    memoryUsageSnapshot,
    cpuUsageSnapshot,
    cpuUsageDiffSnapshot,
    threadCpuUsageSnapshot,
    threadCpuUsageDiffSnapshot,
    resourceUsageSnapshot,
    availableMemoryBytes,
    constrainedMemoryBytes,
    versionsSnapshot,
    readExitCode,
    writeExitCode,
    readTitle,
    writeTitle,
    readUmask,
    writeUmask,
    killProcess,
    getUserId,
    setUserId,
    getGroupIds,
    setGroupIds,
    setGroupNames,
    initGroups
} from "./process/native";
import { ReadStream, WriteStream } from "./process/streams";

export { ReadStream, WriteStream } from "./process/streams";
export {
    WarningOptions,
    ResourceUsage,
    MemoryUsage,
    CpuUsage
} from "./process/values";

declare function readEnvironment(name: string): string | null;
declare function environmentNames(): string[];
declare function setEnvironment(name: string, value: string): void;
declare function removeEnvironment(name: string): void;
declare function onExitNative(listener: owned<(code: int32) => void>): origins<() => void, listener>;
declare function onBeforeExitNative(listener: owned<(code: int32) => void>): origins<() => void, listener>;
declare function onUncaughtNative(listener: owned<(message: string, code: string) => void>): origins<() => void, listener>;
declare function onUnhandledNative(listener: owned<(message: string) => void>): origins<() => void, listener>;
declare function onSignalNative(signal: string, listener: owned<() => void>): origins<() => void, listener>;
declare function emitWarningNative(warning: string, isError: boolean, type: string | null, code: string | null, detail: string | null): void;
declare function onWarningNative(listener: owned<(warning: Error, type: string, code: string | null, detail: string | null) => void>): origins<() => void, listener>;

export class ProcessEnv {
    private readonly handle: ProcessEnvHandle;

    constructor(handle: owned<ProcessEnvHandle>) {
        this.handle = move(handle);
    }

    get(name: string): string | null {
        validateEnvironmentName(name);
        return readEnvironment(name);
    }

    has(name: string): boolean {
        validateEnvironmentName(name);
        return readEnvironment(name) !== null;
    }

    set(name: string, value: string): void {
        validateEnvironmentName(name);
        validateEnvironmentValue(value);
        setEnvironment(name, value);
    }

    unset(name: string): void {
        validateEnvironmentName(name);
        removeEnvironment(name);
    }

    names(): string[] {
        return environmentNames();
    }
}

export function argv(): string[] { return nodeArgv(); }

export function execArgv(): string[] { return nodeExecArgv(); }

export function execPath(): string { return nodeExecPath(); }

export function cwd(): string { return nodeCwd(); }

export function chdir(directory: string): void { nodeChdir(directory); }

export function env(name: string): string | null {
    validateEnvironmentName(name);
    return readEnvironment(name);
}

export function environment(): ProcessEnv {
    return new ProcessEnv(new ProcessEnvHandle());
}

// Node ends only the worker if a worker calls it.
export function exit(code: int32): never {
    if (!nodeIsMainThread()) {
        throw new Error("ERR_WORKER_UNSUPPORTED_OPERATION: Only the first thread of the program can end it");
    }
    nodeExit(float64(code));
}

export function exitCode(): int32 | null {
    const value = readExitCode();
    if (value === null) {
        return null;
    }
    return toInt32Value(value, "ERR_OUT_OF_RANGE: The exit code must be between -2147483648 and 2147483647");
}

export function setExitCode(code: int32 | null): void {
    writeExitCode(code);
}

export function pid(): int32 {
    return toInt32Value(nodePid(), "ERR_OUT_OF_RANGE: The process ID must be between -2147483648 and 2147483647");
}

export function ppid(): int32 {
    return toInt32Value(nodePpid(), "ERR_OUT_OF_RANGE: The parent process ID must be between -2147483648 and 2147483647");
}

export function platform(): string { return nodePlatform(); }

export function arch(): string { return nodeArch(); }

export function version(): string { return nodeVersion(); }

export function versions(): Map<string, string> {
    let result = new Map<string, string>();
    const entries = versionsSnapshot();
    for (const entry of entries) {
        result.set(entry.name, entry.value);
    }
    return move(result);
}

export function release(): string {
    return processReleaseName();
}

export function title(): string {
    return readTitle();
}

export function setTitle(title: string): void {
    writeTitle(title);
}

export function uptime(): float64 { return nodeUptime(); }

export function hrtime(): int64 {
    return hrtimeNanoseconds();
}

export function memoryUsage(): MemoryUsage {
    const usage = memoryUsageSnapshot();
    return new MemoryUsage(
        toNonNegativeInt64(usage.rss, "ERR_OUT_OF_RANGE: The resident set size is out of range"),
        toNonNegativeInt64(usage.heapTotal, "ERR_OUT_OF_RANGE: The heap total is out of range"),
        toNonNegativeInt64(usage.heapUsed, "ERR_OUT_OF_RANGE: The heap used is out of range"),
        toNonNegativeInt64(usage.external, "ERR_OUT_OF_RANGE: The external memory is out of range"),
        toNonNegativeInt64(usage.arrayBuffers, "ERR_OUT_OF_RANGE: The array buffers size is out of range")
    );
}

export function cpuUsage(): CpuUsage {
    return toCpuUsage(cpuUsageSnapshot());
}

export function cpuUsage(previous: CpuUsage): CpuUsage {
    return toCpuUsage(cpuUsageDiffSnapshot(previous.user, previous.system));
}

export function threadCpuUsage(): CpuUsage {
    return toCpuUsage(threadCpuUsageSnapshot());
}

export function threadCpuUsage(previous: CpuUsage): CpuUsage {
    return toCpuUsage(threadCpuUsageDiffSnapshot(previous.user, previous.system));
}

export function resourceUsage(): ResourceUsage {
    const usage = resourceUsageSnapshot();
    return new ResourceUsage(
        toNonNegativeInt64(usage.userCPUTime, "ERR_OUT_OF_RANGE: userCPUTime is out of range"),
        toNonNegativeInt64(usage.systemCPUTime, "ERR_OUT_OF_RANGE: systemCPUTime is out of range"),
        toNonNegativeInt64(usage.maxRSS, "ERR_OUT_OF_RANGE: maxRSS is out of range"),
        toNonNegativeInt64(usage.sharedMemorySize, "ERR_OUT_OF_RANGE: sharedMemorySize is out of range"),
        toNonNegativeInt64(usage.unsharedDataSize, "ERR_OUT_OF_RANGE: unsharedDataSize is out of range"),
        toNonNegativeInt64(usage.unsharedStackSize, "ERR_OUT_OF_RANGE: unsharedStackSize is out of range"),
        toNonNegativeInt64(usage.minorPageFault, "ERR_OUT_OF_RANGE: minorPageFault is out of range"),
        toNonNegativeInt64(usage.majorPageFault, "ERR_OUT_OF_RANGE: majorPageFault is out of range"),
        toNonNegativeInt64(usage.swappedOut, "ERR_OUT_OF_RANGE: swappedOut is out of range"),
        toNonNegativeInt64(usage.fsRead, "ERR_OUT_OF_RANGE: fsRead is out of range"),
        toNonNegativeInt64(usage.fsWrite, "ERR_OUT_OF_RANGE: fsWrite is out of range"),
        toNonNegativeInt64(usage.ipcSent, "ERR_OUT_OF_RANGE: ipcSent is out of range"),
        toNonNegativeInt64(usage.ipcReceived, "ERR_OUT_OF_RANGE: ipcReceived is out of range"),
        toNonNegativeInt64(usage.signalsCount, "ERR_OUT_OF_RANGE: signalsCount is out of range"),
        toNonNegativeInt64(usage.voluntaryContextSwitches, "ERR_OUT_OF_RANGE: voluntaryContextSwitches is out of range"),
        toNonNegativeInt64(usage.involuntaryContextSwitches, "ERR_OUT_OF_RANGE: involuntaryContextSwitches is out of range")
    );
}

export function availableMemory(): int64 {
    return toNonNegativeInt64(availableMemoryBytes(), "ERR_OUT_OF_RANGE: The available memory is out of range");
}

export function constrainedMemory(): int64 {
    return toNonNegativeInt64(constrainedMemoryBytes(), "ERR_OUT_OF_RANGE: The constrained memory is out of range");
}

export function stdout(): WriteStream { return new WriteStream(false); }

export function stderr(): WriteStream { return new WriteStream(true); }

export function stdin(): ReadStream {
    return new ReadStream(new ReadStreamHandle());
}

export function emitWarning(warning: string): void {
    emitWarningNative(warning, false, null, null, null);
}

export function emitWarning(warning: string, type: string): void {
    emitWarningNative(warning, false, type, null, null);
}

export function emitWarning(warning: string, type: string, code: string): void {
    emitWarningNative(warning, false, type, code, null);
}

export function emitWarning(warning: string, options: WarningOptions): void {
    emitWarningNative(warning, false, options.type, options.code, options.detail);
}

export function emitWarning(warning: Error): void {
    emitWarningNative(warning.message, true, null, null, null);
}

export function emitWarning(warning: Error, options: WarningOptions): void {
    emitWarningNative(warning.message, true, options.type, options.code, options.detail);
}

export function onWarning(
    listener: owned<(warning: Error, type: string, code: string | null, detail: string | null) => void>
): origins<EventSubscription, listener> {
    const remove = onWarningNative(move(listener));
    return new EventSubscription(move(remove));
}

export function abort(): never {
    if (!nodeIsMainThread()) {
        throw new Error("ERR_WORKER_UNSUPPORTED_OPERATION: Only the first thread of the program can abort it");
    }
    nodeAbort();
}

export function getuid(): uint32 {
    return toUint32Value(getUserId(0), "ERR_OUT_OF_RANGE: The user ID must be between 0 and 4294967295");
}

export function geteuid(): uint32 {
    return toUint32Value(getUserId(1), "ERR_OUT_OF_RANGE: The effective user ID must be between 0 and 4294967295");
}

export function getgid(): uint32 {
    return toUint32Value(getUserId(2), "ERR_OUT_OF_RANGE: The group ID must be between 0 and 4294967295");
}

export function getegid(): uint32 {
    return toUint32Value(getUserId(3), "ERR_OUT_OF_RANGE: The effective group ID must be between 0 and 4294967295");
}

export function getgroups(): uint32[] {
    const raw = getGroupIds();
    let result: uint32[] = [];
    for (const value of raw) {
        result.add(toUint32Value(value, "ERR_OUT_OF_RANGE: A group ID must be between 0 and 4294967295"));
    }
    return move(result);
}

export function setuid(id: uint32): void {
    setUserId(0, false, id, "");
}

export function setuid(user: string): void {
    setUserId(0, true, 0, user);
}

export function seteuid(id: uint32): void {
    setUserId(1, false, id, "");
}

export function seteuid(user: string): void {
    setUserId(1, true, 0, user);
}

export function setgid(id: uint32): void {
    setUserId(2, false, id, "");
}

export function setgid(group: string): void {
    setUserId(2, true, 0, group);
}

export function setegid(id: uint32): void {
    setUserId(3, false, id, "");
}

export function setegid(group: string): void {
    setUserId(3, true, 0, group);
}

export function setgroups(groups: uint32[]): void {
    setGroupIds(groups);
}

export function setgroups(groups: string[]): void {
    setGroupNames(groups);
}

export function initgroups(user: string, extraGroup: uint32): void {
    initGroups(user, extraGroup);
}

export function initgroups(user: string, extraGroup: string): void {
    initGroups(user, extraGroup);
}

export function initgroups(user: uint32, extraGroup: uint32): void {
    initGroups(user, extraGroup);
}

export function initgroups(user: uint32, extraGroup: string): void {
    initGroups(user, extraGroup);
}

export function kill(pid: int32, signal: string): boolean {
    validateSignal(signal, false);
    return killProcess(pid, signal);
}

export function onExit(listener: owned<(code: int32) => void>): origins<EventSubscription, listener> {
    const remove = onExitNative(move(listener));
    return new EventSubscription(move(remove));
}

export function onBeforeExit(listener: owned<(code: int32) => void>): origins<EventSubscription, listener> {
    const remove = onBeforeExitNative(move(listener));
    return new EventSubscription(move(remove));
}

export function onUncaughtException(
    listener: owned<(message: string, code: string) => void>
): origins<EventSubscription, listener> {
    const remove = onUncaughtNative(move(listener));
    return new EventSubscription(move(remove));
}

export function onUnhandledRejection(
    listener: owned<(message: string) => void>
): origins<EventSubscription, listener> {
    const remove = onUnhandledNative(move(listener));
    return new EventSubscription(move(remove));
}

export function onSignal(
    signal: string,
    listener: owned<() => void>
): origins<EventSubscription, listener> {
    validateSignal(signal, false);
    const remove = onSignalNative(signal, move(listener));
    return new EventSubscription(move(remove));
}

export function umask(): uint32 {
    return toUint32Value(readUmask(), "ERR_OUT_OF_RANGE: The umask must be between 0 and 4294967295");
}

export function umask(mask: uint32): uint32 {
    return toUint32Value(writeUmask(mask), "ERR_OUT_OF_RANGE: The umask must be between 0 and 4294967295");
}

function toCpuUsage(snapshot: CpuSnapshot): CpuUsage {
    return new CpuUsage(
        toSignedInt64(snapshot.user, "ERR_OUT_OF_RANGE: The CPU user time is out of range"),
        toSignedInt64(snapshot.system, "ERR_OUT_OF_RANGE: The CPU system time is out of range")
    );
}
