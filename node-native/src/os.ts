import { linux } from "./system/host";
import { sortedOrder } from "./text/order";
import { variable as env } from "./system/context";
import { errors, priorities, signals } from "./os/constants";
import {
    CpuInfo,
    NetworkAddress,
    NetworkInterface,
    OsConstants,
    UserInfo
} from "./os/values";

export {
    CpuInfo,
    NetworkAddress,
    NetworkInterface,
    OsConstants,
    UserInfo
} from "./os/values";

declare function targetArchitecture(): string;
declare function processors(): uint32;
declare function accountFolder(): string;
declare function machineName(): string;
declare function kernelMachine(): string;
declare function releaseName(): string;
declare function versionName(): string;
declare function systemName(): string;
declare function freeMemory(): int64;
declare function totalMemory(): int64;
declare function systemUptime(): float64;
declare function loadAverages(): float64[];
declare class CpuPage {
    private constructor();
    models(): string[];
    speeds(): uint32[];
    times(): float64[];
}
declare function cpuSnapshot(): CpuPage;
declare class NetworkRow {
    private constructor();
    owner(): uint32;
    address(): string;
    netmask(): string;
    family(): int32;
    mac(): string;
    internal(): boolean;
    scope(): uint32 | null;
}
declare class Interfaces {
    private constructor();
    names(): string[];
    rows(): NetworkRow[];
}
declare function networkSnapshot(): Interfaces;
declare class Account {
    private constructor();
    username(): string;
    uid(): int64;
    gid(): int64;
    shell(): string;
    home(): string;
}
declare function accountDetails(): Account;
declare function processPriority(pid: int32): int32;
declare function setProcessPriority(pid: int32, priority: int32): void;

export function EOL(): string { return "\n"; }

export function arch(): string { return targetArchitecture(); }

export function availableParallelism(): uint32 { return processors(); }

export function constants(): OsConstants {
    return new OsConstants(signals(), errors(), priorities());
}

export function cpus(): CpuInfo[] {
    const page = cpuSnapshot();
    const models = page.models();
    const speeds = page.speeds();
    const times = page.times();
    let result: CpuInfo[] = [];
    for (let i: uint32 = 0; i < models.count; i += 1) {
        const at = i * 5;
        result.add(new CpuInfo(
            models[i],
            speeds[i],
            times[at],
            times[at + 1],
            times[at + 2],
            times[at + 3],
            times[at + 4]
        ));
    }
    return move(result);
}

export function devNull(): string { return "/dev/null"; }

export function endianness(): string { return "LE"; }

export function freemem(): int64 {
    return toBytes(
        freeMemory(),
        "ERR_OUT_OF_RANGE: The free memory cannot be negative"
    );
}

export function getPriority(): int32 { return processPriority(0); }

export function getPriority(pid: int32): int32 { return processPriority(pid); }

export function homedir(): string { return env("HOME") ?? accountFolder(); }

export function hostname(): string { return machineName(); }

export function loadavg(): float64[] { return loadAverages(); }

export function machine(): string { return kernelMachine(); }

export function networkInterfaces(): NetworkInterface[] {
    const page = networkSnapshot();
    const names = page.names();
    const rows = page.rows();
    const order = sortedOrder(names);
    let result: NetworkInterface[] = [];
    for (const owner of order) {
        let found: NetworkAddress[] = [];
        for (const row of rows) {
            if (row.owner() !== owner) continue;
            found.add(new NetworkAddress(
                row.address(), row.netmask(), familyText(row.family()), row.mac(), row.internal(), row.scope()
            ));
        }
        result.add(new NetworkInterface(names[owner], move(found)));
    }
    return move(result);
}

export function platform(): string { return linux() ? "linux" : "darwin"; }

export function release(): string { return releaseName(); }

export function setPriority(priority: int32): void {
    validatePriority(priority);
    setProcessPriority(0, priority);
}

export function setPriority(pid: int32, priority: int32): void {
    validatePriority(priority);
    setProcessPriority(pid, priority);
}

export function tmpdir(): string {
    let folder = env("TMPDIR") ?? "";
    if (folder.isEmpty) folder = env("TMP") ?? "";
    if (folder.isEmpty) folder = env("TEMP") ?? "";
    if (folder.isEmpty) return "/tmp";
    if (folder !== "/" && folder.endsWith("/")) {
        return folder.slice(folder.start, folder.findLast("/") ?? folder.end);
    }
    return folder;
}

export function totalmem(): int64 {
    return toBytes(
        totalMemory(),
        "ERR_OUT_OF_RANGE: The total memory cannot be negative"
    );
}

export function type(): string { return systemName(); }

export function uptime(): float64 { return systemUptime(); }

export function userInfo(): UserInfo {
    const entry = accountDetails();
    const username = entry.username();
    const uid = entry.uid();
    const gid = entry.gid();
    const shell = entry.shell();
    const home = entry.home();
    return new UserInfo(
        username,
        toInt32Exact(
            uid,
            "ERR_OUT_OF_RANGE: The user ID must be between -2147483648 and 2147483647"
        ),
        toInt32Exact(
            gid,
            "ERR_OUT_OF_RANGE: The group ID must be between -2147483648 and 2147483647"
        ),
        shell,
        home
    );
}

export function version(): string { return versionName(); }

function familyText(family: int32): string {
    return family === 4 ? "IPv4" : "IPv6";
}

function toBytes(value: int64, message: string): int64 {
    if (value < 0) {
        throw new Error(message);
    }
    return value;
}

function toInt32Exact(value: int64, message: string): int32 {
    if (value < -2147483648 || value > 2147483647) {
        throw new Error(message);
    }
    return int32(value);
}

function validatePriority(priority: int32): void {
    if (priority < -20 || priority > 19) {
        throw new Error("ERR_OUT_OF_RANGE: The priority must be between -20 and 19");
    }
}
