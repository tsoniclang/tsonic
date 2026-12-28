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

export declare class ProcessEnvHandle implements ImplicitlyCopyable {
    constructor();
}

export declare class ReadStreamHandle implements ImplicitlyCopyable {
    constructor();
    stream(): NativeStream;
    decodeWrite(data: Slice<uint8>): string;
    decodeEnd(): string;
}

export declare function stdoutStream(): NativeStream;
export declare function stderrStream(): NativeStream;
export declare function stdinIsRaw(): boolean;
export declare function setStdinRawMode(enabled: boolean): void;
export declare function signalSupported(signal: string, child: boolean): boolean;
export declare function writeOut(text: string): void;
export declare function writeError(text: string): void;
export declare function stdoutIsTTY(): boolean;
export declare function stderrIsTTY(): boolean;
export declare function stdoutColumns(): float64 | null;
export declare function stdoutRows(): float64 | null;
export declare function stderrColumns(): float64 | null;
export declare function stderrRows(): float64 | null;
export declare function stdinIsTTY(): boolean;

export declare function onOutputError(isError: boolean, listener: owned<(error: Error) => void>): origins<() => void, listener>;
export declare function onOutputDrain(isError: boolean, listener: owned<() => void>): origins<() => void, listener>;
export declare function onOutputResize(isError: boolean, listener: owned<() => void>): origins<() => void, listener>;
export declare function onInputError(listener: owned<(error: Error) => void>): origins<() => void, listener>;

export declare function processReleaseName(): string;
export declare function hrtimeNanoseconds(): int64;
export declare function memoryUsageSnapshot(): MemoryUsageSnapshot;
export declare function cpuUsageSnapshot(): CpuSnapshot;
export declare function cpuUsageDiffSnapshot(user: int64, system: int64): CpuSnapshot;
export declare function threadCpuUsageSnapshot(): CpuSnapshot;
export declare function threadCpuUsageDiffSnapshot(user: int64, system: int64): CpuSnapshot;
export declare function resourceUsageSnapshot(): ResourceUsageSnapshot;
export declare function availableMemoryBytes(): float64;
export declare function constrainedMemoryBytes(): float64;
export declare function versionsSnapshot(): VersionPair[];

export declare function readExitCode(): float64 | null;
export declare function writeExitCode(value: int32 | null): void;
export declare function readTitle(): string;
export declare function writeTitle(title: string): void;
export declare function readUmask(): float64;
export declare function writeUmask(mask: uint32): float64;
export declare function killProcess(pid: int32, signal: string): boolean;

export declare function getUserId(kind: int32): float64;
export declare function setUserId(kind: int32, isName: boolean, id: uint32, name: string): void;
export declare function getGroupIds(): float64[];
export declare function setGroupIds(ids: uint32[]): void;
export declare function setGroupNames(names: string[]): void;
export declare function initGroups(user: string | uint32, group: string | uint32): void;

export declare function colorDepth(error: boolean): uint32;
export declare function hasColors(error: boolean, count: uint32 | null): boolean;
export declare function clearLine(error: boolean, direction: int32): boolean;
export declare function clearScreenDown(error: boolean): boolean;
export declare function cursorTo(error: boolean, x: int32, y: int32 | null): boolean;
export declare function moveCursor(error: boolean, dx: int32, dy: int32): boolean;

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
