import { isEmpty, startsWith } from "common:text";
import {
    HostMemoryUsageSnapshot_Object,
    HostResourceUsageSnapshot_Object,
    HostCpuSnapshot_Object,
    HostCpuSnapshot,
    cpuUsage,
    threadCpuUsage,
    memoryUsage,
    resourceUsage,
    release as nodeRelease,
} from "process";
export {
    availableMemory as availableMemoryBytes,
    constrainedMemory as constrainedMemoryBytes,
    umask as readUmask,
} from "process";

export function processReleaseName(): string {
    return nodeRelease().name();
}

import { hostFailure } from "common:host-failure";
import { int64From, uint32From } from "common:numbers/exact";
import {
    HostVersionPair_Object,
    clearLine as jsClearLine,
    colorDepth as jsColorDepth,
    cursorTo as jsCursorTo,
    getUserId as jsGetUserId,
    hasColors as jsHasColors,
    hrtimeNanoseconds as jsHrtimeNanoseconds,
    initGroups as jsInitGroups,
    killProcess as jsKillProcess,
    moveCursor as jsMoveCursor,
    setGroupIds as jsSetGroupIds,
    setUserId as jsSetUserId,
    versionsSnapshot as jsVersionsSnapshot,
    writeExitCode as jsWriteExitCode,
    writeUmask as jsWriteUmask,
} from "./native-host.js";
export {
    ProcessEnvHandle,
    ReadStreamHandle,
    clearScreenDown,
    getGroupIds,
    onInputError,
    onOutputDrain,
    onOutputError,
    onOutputResize,
    readExitCode,
    readTitle,
    setGroupNames,
    setStdinRawMode,
    signalSupported,
    stderrColumns,
    stderrIsTTY,
    stderrRows,
    stderrStream,
    stdinIsRaw,
    stdinIsTTY,
    stdoutColumns,
    stdoutIsTTY,
    stdoutRows,
    stdoutStream,
    writeError,
    writeOut,
    writeTitle,
} from "./native-host.js";
import type { NativeStream } from "../stream/platform";

export type MemoryUsageSnapshot = {
    rss: float64;
    heapTotal: float64;
    heapUsed: float64;
    external: float64;
    arrayBuffers: float64;
};

export type CpuSnapshot = {
    user: float64;
    system: float64;
};

export type ResourceUsageSnapshot = {
    userCPUTime: float64;
    systemCPUTime: float64;
    maxRSS: float64;
    sharedMemorySize: float64;
    unsharedDataSize: float64;
    unsharedStackSize: float64;
    minorPageFault: float64;
    majorPageFault: float64;
    swappedOut: float64;
    fsRead: float64;
    fsWrite: float64;
    ipcSent: float64;
    ipcReceived: float64;
    signalsCount: float64;
    voluntaryContextSwitches: float64;
    involuntaryContextSwitches: float64;
};

export type VersionPair = {
    name: string;
    value: string;
};

export function hrtimeNanoseconds(): int64 {
    return int64From(jsHrtimeNanoseconds());
}
export function memoryUsageSnapshot(): MemoryUsageSnapshot {
    return readMemoryUsageSnapshot(memoryUsage());
}

function usageError(error: owned<Error>): Error {
    const detail = hostFailure(error);
    if (detail !== null) {
        const code = detail.nativeCode;
        if (is<string>(code) && !code.isEmpty() && !error.message.startsWith(code + ":")) {
            return new Error(code + ": " + error.message);
        }
    }
    return move(error);
}

export function cpuUsageSnapshot(): CpuSnapshot {
    try {
        return readCpuSnapshot(cpuUsage());
    } catch (error) {
        throw usageError(move(error));
    }
}
export function cpuUsageDiffSnapshot(user: int64, system: int64): CpuSnapshot {
    try {
        return readCpuSnapshot(cpuUsage(new HostCpuSnapshot(float64(user), float64(system))));
    } catch (error) {
        throw usageError(move(error));
    }
}
export function threadCpuUsageSnapshot(): CpuSnapshot {
    try {
        return readCpuSnapshot(threadCpuUsage());
    } catch (error) {
        throw usageError(move(error));
    }
}
export function threadCpuUsageDiffSnapshot(user: int64, system: int64): CpuSnapshot {
    try {
        return readCpuSnapshot(threadCpuUsage(new HostCpuSnapshot(float64(user), float64(system))));
    } catch (error) {
        throw usageError(move(error));
    }
}
export function resourceUsageSnapshot(): ResourceUsageSnapshot {
    return readResourceUsageSnapshot(resourceUsage());
}

export function versionsSnapshot(): VersionPair[] {
    return readVersionPairList(jsVersionsSnapshot());
}

export function writeExitCode(value: int32 | null): void {
    jsWriteExitCode(sendInt32OrNull(value));
}

export function writeUmask(mask: uint32): float64 {
    return jsWriteUmask(float64(mask));
}
export function killProcess(pid: int32, signal: string): boolean {
    return jsKillProcess(float64(pid), signal);
}

export function getUserId(kind: int32): float64 {
    return jsGetUserId(float64(kind));
}
export function setUserId(kind: int32, isName: boolean, id: uint32, name: string): void {
    jsSetUserId(float64(kind), isName, float64(id), name);
}

export function setGroupIds(ids: uint32[]): void {
    let numbers: float64[] = [];
    for (const id of ids) {
        numbers.push(float64(id));
    }
    jsSetGroupIds(numbers);
}

export function initGroups(user: string | uint32, group: string | uint32): void {
    jsInitGroups(
        is<string>(user) ? user : null,
        is<string>(user) ? null : float64(user),
        is<string>(group) ? group : null,
        is<string>(group) ? null : float64(group),
    );
}

export function colorDepth(error: boolean): uint32 {
    return uint32From(jsColorDepth(error));
}
export function hasColors(error: boolean, count: uint32 | null): boolean {
    return jsHasColors(error, sendUint32OrNull(count));
}
export function clearLine(error: boolean, direction: int32): boolean {
    return jsClearLine(error, float64(direction));
}

export function cursorTo(error: boolean, x: int32, y: int32 | null): boolean {
    return jsCursorTo(error, float64(x), sendInt32OrNull(y));
}
export function moveCursor(error: boolean, dx: int32, dy: int32): boolean {
    return jsMoveCursor(error, float64(dx), float64(dy));
}

export function toInt32Value(value: float64, message: string): int32 {
    if (!(value >= -2147483648.0 && value <= 2147483647.0)) {
        throw new Error(message);
    }
    const converted = int32(value);
    if (float64(converted) !== value) {
        throw new Error(message);
    }
    return converted;
}

export function toUint32Value(value: float64, message: string): uint32 {
    if (!(value >= 0.0 && value <= 4294967295.0)) {
        throw new Error(message);
    }
    const converted = uint32(value);
    if (float64(converted) !== value) {
        throw new Error(message);
    }
    return converted;
}

export function toSignedInt64(value: float64, message: string): int64 {
    if (!(value >= -9007199254740991.0 && value <= 9007199254740991.0)) {
        throw new Error(message);
    }
    const converted = int64(value);
    if (float64(converted) !== value) {
        throw new Error(message);
    }
    return converted;
}

export function toNonNegativeInt64(value: float64, message: string): int64 {
    if (!(value >= 0.0 && value <= 9007199254740991.0)) {
        throw new Error(message);
    }
    const converted = int64(value);
    if (float64(converted) !== value) {
        throw new Error(message);
    }
    return converted;
}

function readMemoryUsageSnapshot(item: HostMemoryUsageSnapshot_Object): MemoryUsageSnapshot {
    return {
        rss: item.rss(),
        heapTotal: item.heapTotal(),
        heapUsed: item.heapUsed(),
        external: item.external(),
        arrayBuffers: item.arrayBuffers(),
    };
}

function readCpuSnapshot(item: HostCpuSnapshot_Object): CpuSnapshot {
    return {
        user: item.user(),
        system: item.system(),
    };
}

function readResourceUsageSnapshot(item: HostResourceUsageSnapshot_Object): ResourceUsageSnapshot {
    return {
        userCPUTime: item.userCPUTime(),
        systemCPUTime: item.systemCPUTime(),
        maxRSS: item.maxRSS(),
        sharedMemorySize: item.sharedMemorySize(),
        unsharedDataSize: item.unsharedDataSize(),
        unsharedStackSize: item.unsharedStackSize(),
        minorPageFault: item.minorPageFault(),
        majorPageFault: item.majorPageFault(),
        swappedOut: item.swappedOut(),
        fsRead: item.fsRead(),
        fsWrite: item.fsWrite(),
        ipcSent: item.ipcSent(),
        ipcReceived: item.ipcReceived(),
        signalsCount: item.signalsCount(),
        voluntaryContextSwitches: item.voluntaryContextSwitches(),
        involuntaryContextSwitches: item.involuntaryContextSwitches(),
    };
}

function readVersionPair(item: HostVersionPair_Object): VersionPair {
    return {
        name: item.name(),
        value: item.value(),
    };
}

function readVersionPairList(items: HostVersionPair_Object[]): VersionPair[] {
    let result: VersionPair[] = [];
    result.reserve(items.len());
    for (const item of items) {
        result.push(readVersionPair(item));
    }
    return move(result);
}

function sendInt32OrNull(item: int32 | null): float64 | null {
    if (item === null) {
        return null;
    }
    return float64(item);
}

function sendUint32OrNull(item: uint32 | null): float64 | null {
    if (item === null) {
        return null;
    }
    return float64(item);
}
