import { int64From, uint32From } from "common:numbers/exact";
import {
    HostCpuSnapshot_Object,
    HostMemoryUsageSnapshot_Object,
    HostResourceUsageSnapshot_Object,
    HostVersionPair_Object,
    clearLine as jsClearLine,
    colorDepth as jsColorDepth,
    cpuUsageDiffSnapshot as jsCpuUsageDiffSnapshot,
    cpuUsageSnapshot as jsCpuUsageSnapshot,
    cursorTo as jsCursorTo,
    getUserId as jsGetUserId,
    hasColors as jsHasColors,
    hrtimeNanoseconds as jsHrtimeNanoseconds,
    initGroups as jsInitGroups,
    killProcess as jsKillProcess,
    memoryUsageSnapshot as jsMemoryUsageSnapshot,
    moveCursor as jsMoveCursor,
    resourceUsageSnapshot as jsResourceUsageSnapshot,
    setGroupIds as jsSetGroupIds,
    setUserId as jsSetUserId,
    threadCpuUsageDiffSnapshot as jsThreadCpuUsageDiffSnapshot,
    threadCpuUsageSnapshot as jsThreadCpuUsageSnapshot,
    versionsSnapshot as jsVersionsSnapshot,
    writeExitCode as jsWriteExitCode,
    writeUmask as jsWriteUmask
} from "./native-host.js";
export {
    ProcessEnvHandle,
    ReadStreamHandle,
    availableMemoryBytes,
    clearScreenDown,
    constrainedMemoryBytes,
    getGroupIds,
    onInputError,
    onOutputDrain,
    onOutputError,
    onOutputResize,
    processReleaseName,
    readExitCode,
    readTitle,
    readUmask,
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
    writeTitle
} from "./native-host.js";
import type { NativeStream } from "../stream/platform";

export type MemoryUsageSnapshot = {
    rss: float64,
    heapTotal: float64,
    heapUsed: float64,
    external: float64,
    arrayBuffers: float64
};

export type CpuSnapshot = {
    user: float64,
    system: float64
};

export type ResourceUsageSnapshot = {
    userCPUTime: float64,
    systemCPUTime: float64,
    maxRSS: float64,
    sharedMemorySize: float64,
    unsharedDataSize: float64,
    unsharedStackSize: float64,
    minorPageFault: float64,
    majorPageFault: float64,
    swappedOut: float64,
    fsRead: float64,
    fsWrite: float64,
    ipcSent: float64,
    ipcReceived: float64,
    signalsCount: float64,
    voluntaryContextSwitches: float64,
    involuntaryContextSwitches: float64
};

export type VersionPair = {
    name: string,
    value: string
};

export function hrtimeNanoseconds(): int64 {
    return int64From(jsHrtimeNanoseconds());
}
export function memoryUsageSnapshot(): MemoryUsageSnapshot {
    return readMemoryUsageSnapshot(jsMemoryUsageSnapshot());
}
export function cpuUsageSnapshot(): CpuSnapshot {
    return readCpuSnapshot(jsCpuUsageSnapshot());
}
export function cpuUsageDiffSnapshot(user: int64, system: int64): CpuSnapshot {
    return readCpuSnapshot(jsCpuUsageDiffSnapshot(`${user}`, `${system}`));
}
export function threadCpuUsageSnapshot(): CpuSnapshot {
    return readCpuSnapshot(jsThreadCpuUsageSnapshot());
}
export function threadCpuUsageDiffSnapshot(user: int64, system: int64): CpuSnapshot {
    return readCpuSnapshot(jsThreadCpuUsageDiffSnapshot(`${user}`, `${system}`));
}
export function resourceUsageSnapshot(): ResourceUsageSnapshot {
    return readResourceUsageSnapshot(jsResourceUsageSnapshot());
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
    for (const id of ids) numbers.add(float64(id));
    jsSetGroupIds(numbers);
}

export function initGroups(user: string | uint32, group: string | uint32): void {
    if (typeof user === "string") {
        if (typeof group === "string") jsInitGroups(user, group);
        else jsInitGroups(user, float64(group));
    } else if (typeof group === "string") jsInitGroups(float64(user), group);
    else jsInitGroups(float64(user), float64(group));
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
        arrayBuffers: item.arrayBuffers()
    };
}

function readCpuSnapshot(item: HostCpuSnapshot_Object): CpuSnapshot {
    return {
        user: item.user(),
        system: item.system()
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
        involuntaryContextSwitches: item.involuntaryContextSwitches()
    };
}

function readVersionPair(item: HostVersionPair_Object): VersionPair {
    return {
        name: item.name(),
        value: item.value()
    };
}

function readVersionPairList(items: HostVersionPair_Object[]): VersionPair[] {
    let result: VersionPair[] = [];
    result.reserve(items.count);
    for (const item of items) result.add(readVersionPair(item));
    return move(result);
}

function sendInt32OrNull(item: int32 | null): float64 | null {
    if (item === null) return null;
    return float64(item);
}

function sendUint32OrNull(item: uint32 | null): float64 | null {
    if (item === null) return null;
    return float64(item);
}
