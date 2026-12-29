import { contains } from "common:text";
export class WarningOptions {
    type: string | null;
    code: string | null;
    detail: string | null;

    constructor() {
        this.type = null;
        this.code = null;
        this.detail = null;
    }
}

export class ResourceUsage {
    readonly userCPUTime: int64;
    readonly systemCPUTime: int64;
    readonly maxRSS: int64;
    readonly sharedMemorySize: int64;
    readonly unsharedDataSize: int64;
    readonly unsharedStackSize: int64;
    readonly minorPageFault: int64;
    readonly majorPageFault: int64;
    readonly swappedOut: int64;
    readonly fsRead: int64;
    readonly fsWrite: int64;
    readonly ipcSent: int64;
    readonly ipcReceived: int64;
    readonly signalsCount: int64;
    readonly voluntaryContextSwitches: int64;
    readonly involuntaryContextSwitches: int64;

    constructor(
        userCPUTime: int64,
        systemCPUTime: int64,
        maxRSS: int64,
        sharedMemorySize: int64,
        unsharedDataSize: int64,
        unsharedStackSize: int64,
        minorPageFault: int64,
        majorPageFault: int64,
        swappedOut: int64,
        fsRead: int64,
        fsWrite: int64,
        ipcSent: int64,
        ipcReceived: int64,
        signalsCount: int64,
        voluntaryContextSwitches: int64,
        involuntaryContextSwitches: int64
    ) {
        this.userCPUTime = userCPUTime;
        this.systemCPUTime = systemCPUTime;
        this.maxRSS = maxRSS;
        this.sharedMemorySize = sharedMemorySize;
        this.unsharedDataSize = unsharedDataSize;
        this.unsharedStackSize = unsharedStackSize;
        this.minorPageFault = minorPageFault;
        this.majorPageFault = majorPageFault;
        this.swappedOut = swappedOut;
        this.fsRead = fsRead;
        this.fsWrite = fsWrite;
        this.ipcSent = ipcSent;
        this.ipcReceived = ipcReceived;
        this.signalsCount = signalsCount;
        this.voluntaryContextSwitches = voluntaryContextSwitches;
        this.involuntaryContextSwitches = involuntaryContextSwitches;
    }
}

export class MemoryUsage {
    readonly rss: int64;
    readonly heapTotal: int64;
    readonly heapUsed: int64;
    readonly external: int64;
    readonly arrayBuffers: int64;

    constructor(
        rss: int64,
        heapTotal: int64,
        heapUsed: int64,
        external: int64,
        arrayBuffers: int64
    ) {
        this.rss = rss;
        this.heapTotal = heapTotal;
        this.heapUsed = heapUsed;
        this.external = external;
        this.arrayBuffers = arrayBuffers;
    }
}

export class CpuUsage {
    readonly user: int64;
    readonly system: int64;

    constructor(user: int64, system: int64) {
        this.user = user;
        this.system = system;
    }
}

export function validateEnvironmentName(name: string): void {
    if (name.contains("\x00")) {
        throw new Error("ERR_INVALID_ARG_VALUE: The environment variable name must not contain null bytes");
    }
}

export function validateEnvironmentValue(value: string): void {
    if (value.contains("\x00")) {
        throw new Error("ERR_INVALID_ARG_VALUE: The environment variable value must not contain null bytes");
    }
}
