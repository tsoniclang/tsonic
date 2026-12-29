import { end, endsWith, findLast, isEmpty, slice, start } from "common:text";
import {
    kernelSnapshot,
    processPriority,
    setProcessPriority,
    freeMemory,
    totalMemory,
    systemUptime,
    loadAverages,
} from "common:process/machine";
export { availableParallelism } from "common:process/machine";
import { networkSnapshot, accountDetails, cpuSnapshot } from "common:process/snapshots";
import { sortedOrder } from "./text/order";
import { variable as env } from "./system/context";
import { errors, priorities, signals } from "./os/constants";
import { CpuInfo, NetworkAddress, NetworkInterface, OsConstants, UserInfo } from "./os/values";

export { CpuInfo, NetworkAddress, NetworkInterface, OsConstants, UserInfo } from "./os/values";

export function EOL(): string {
    return "\n";
}

export function constants(): OsConstants {
    return new OsConstants(signals(), errors(), priorities());
}

export function cpus(): CpuInfo[] {
    let result: CpuInfo[] = [];
    for (const sample of cpuSnapshot()) {
        result.push(
            new CpuInfo(
                sample.model,
                sample.speed,
                sample.times[0],
                sample.times[1],
                sample.times[2],
                sample.times[3],
                sample.times[4],
            ),
        );
    }
    return move(result);
}

export function devNull(): string {
    return "/dev/null";
}

export function endianness(): string {
    return "LE";
}

export function freemem(): int64 {
    return freeMemory();
}

export function getPriority(): int32 {
    return processPriority(0);
}

export function getPriority(pid: int32): int32 {
    return processPriority(pid);
}

export function homedir(): string {
    return env("HOME") ?? accountDetails().home;
}

export function hostname(): string {
    return kernelSnapshot()[1];
}

export function loadavg(): float64[] {
    return loadAverages();
}

export function machine(): string {
    return kernelSnapshot()[4];
}

export function networkInterfaces(): NetworkInterface[] {
    const page = networkSnapshot();
    const order = sortedOrder(page.names);
    let result: NetworkInterface[] = [];
    for (const owner of order) {
        let found: NetworkAddress[] = [];
        for (const row of page.rows) {
            if (row.owner !== owner) {
                continue;
            }
            found.push(
                new NetworkAddress(row.address, row.netmask, familyText(row.family), row.mac, row.internal, row.scope),
            );
        }
        result.push(new NetworkInterface(page.names[owner], move(found)));
    }
    return move(result);
}

export function release(): string {
    return kernelSnapshot()[2];
}

export function setPriority(priority: int32): void {
    setProcessPriority(0, priority);
}

export function setPriority(pid: int32, priority: int32): void {
    setProcessPriority(pid, priority);
}

export function tmpdir(): string {
    let folder = env("TMPDIR") ?? "";
    if (folder.isEmpty()) {
        folder = env("TMP") ?? "";
    }
    if (folder.isEmpty()) {
        folder = env("TEMP") ?? "";
    }
    if (folder.isEmpty()) {
        return "/tmp";
    }
    if (folder !== "/" && folder.endsWith("/")) {
        return folder.slice(folder.start(), folder.findLast("/") ?? folder.end());
    }
    return folder;
}

export function totalmem(): int64 {
    return totalMemory();
}

export function type(): string {
    return kernelSnapshot()[0];
}

export function uptime(): float64 {
    return systemUptime();
}

export function userInfo(): UserInfo {
    const entry = accountDetails();
    const username = entry.username;
    const uid = entry.uid;
    const gid = entry.gid;
    const shell = entry.shell;
    const home = entry.home;
    return new UserInfo(
        username,
        toInt32Exact(uid, "ERR_OUT_OF_RANGE: The user ID must be between -2147483648 and 2147483647"),
        toInt32Exact(gid, "ERR_OUT_OF_RANGE: The group ID must be between -2147483648 and 2147483647"),
        shell,
        home,
    );
}

export function version(): string {
    return kernelSnapshot()[3];
}

function familyText(family: int32): string {
    return family === 4 ? "IPv4" : "IPv6";
}

function toInt32Exact(value: int64, message: string): int32 {
    if (value < -2147483648 || value > 2147483647) {
        throw new Error(message);
    }
    return int32(value);
}
