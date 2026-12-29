import { Map } from "common:collections";
import {
    CpuInfo,
    EOL,
    NetworkAddress,
    NetworkInterface,
    OsConstants,
    UserInfo,
    availableParallelism,
    constants,
    cpus,
    devNull,
    endianness,
    freemem,
    getPriority,
    homedir,
    hostname,
    loadavg,
    machine,
    networkInterfaces,
    release,
    setPriority,
    tmpdir,
    totalmem,
    type,
    uptime,
    userInfo,
    version,
} from "node:os";

export function main(): void {
    if (availableParallelism() < 1) {
        throw new Error("cpus");
    }
    if (EOL() !== "\n" || devNull() !== "/dev/null" || endianness() !== "LE") {
        throw new Error("os");
    }
}

// The checker validates these calls without executing host operations.

function observe<T>(value: T): void {}

function checkCpuInfoFields(subject: CpuInfo): void {
    observe(subject.model);
    observe(subject.speedMhz);
    observe(subject.timesUserMs);
    observe(subject.timesNiceMs);
    observe(subject.timesSysMs);
    observe(subject.timesIdleMs);
    observe(subject.timesIrqMs);
}

function checkCpuInfoConstruction(
    model: string,
    speedMhz: uint32,
    timesUserMs: float64,
    timesNiceMs: float64,
    timesSysMs: float64,
    timesIdleMs: float64,
    timesIrqMs: float64,
): void {
    new CpuInfo(model, speedMhz, timesUserMs, timesNiceMs, timesSysMs, timesIdleMs, timesIrqMs);
}

function checkEOL(): void {
    EOL();
}

function checkNetworkAddressFields(subject: NetworkAddress): void {
    observe(subject.address);
    observe(subject.netmask);
    observe(subject.family);
    observe(subject.mac);
    observe(subject.internal);
    observe(subject.scopeId);
}

function checkNetworkAddressConstruction(
    address: string,
    netmask: string,
    family: string,
    mac: string,
    internal: boolean,
    scopeId: uint32 | null,
): void {
    new NetworkAddress(address, netmask, family, mac, internal, scopeId);
}

function checkNetworkInterfaceFields(subject: NetworkInterface): void {
    observe(subject.name);
    observe(subject.addresses);
}

function checkNetworkInterfaceConstruction(name: string, addresses: owned<NetworkAddress[]>): void {
    new NetworkInterface(name, move(addresses));
}

function checkOsConstantsFields(subject: OsConstants): void {
    observe(subject.signals);
    observe(subject.errno);
    observe(subject.priority);
}

function checkOsConstantsConstruction(
    signals: owned<Map<string, int32>>,
    errno: owned<Map<string, int32>>,
    priority: owned<Map<string, int32>>,
): void {
    new OsConstants(move(signals), move(errno), move(priority));
}

function checkUserInfoFields(subject: UserInfo): void {
    observe(subject.username);
    observe(subject.uid);
    observe(subject.gid);
    observe(subject.shell);
    observe(subject.homedir);
}

function checkUserInfoConstruction(
    username: string,
    uid: int32,
    gid: int32,
    shell: string | null,
    homedir: string,
): void {
    new UserInfo(username, uid, gid, shell, homedir);
}

function checkAvailableParallelism(): void {
    availableParallelism();
}
function checkConstants(): void {
    constants();
}
function checkCpus(): void {
    cpus();
}
function checkDevNull(): void {
    devNull();
}
function checkEndianness(): void {
    endianness();
}
function checkFreemem(): void {
    freemem();
}
function checkGetPriority(): void {
    getPriority();
}
function checkHomedir(): void {
    homedir();
}
function checkHostname(): void {
    hostname();
}
function checkLoadavg(): void {
    loadavg();
}
function checkMachine(): void {
    machine();
}
function checkNetworkInterfaces(): void {
    networkInterfaces();
}
function checkRelease(): void {
    release();
}
function checkSetPriority(priority: int32): void {
    setPriority(priority);
}
function checkTmpdir(): void {
    tmpdir();
}
function checkTotalmem(): void {
    totalmem();
}
function checkType(): void {
    type();
}
function checkUptime(): void {
    uptime();
}
function checkUserInfo(): void {
    userInfo();
}
function checkVersion(): void {
    version();
}
