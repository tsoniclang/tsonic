import { Map } from "common:collections";
import { CpuInfo, NetworkAddress, NetworkInterface, OsConstants, UserInfo, getPriority } from "node:os";
import { stdout } from "node:process";

function cpuFields(): void {
    const cpu = new CpuInfo("Test CPU 9000", 2400, 10.5, 1.25, 3.5, 42.0, 0.75);
    if (cpu.model !== "Test CPU 9000") throw new Error("CpuInfo.model mismatch");
    if (cpu.speedMhz !== 2400) throw new Error("CpuInfo.speedMhz mismatch");
    if (cpu.timesUserMs !== 10.5) throw new Error("CpuInfo.timesUserMs mismatch");
    if (cpu.timesNiceMs !== 1.25) throw new Error("CpuInfo.timesNiceMs mismatch");
    if (cpu.timesSysMs !== 3.5) throw new Error("CpuInfo.timesSysMs mismatch");
    if (cpu.timesIdleMs !== 42.0) throw new Error("CpuInfo.timesIdleMs mismatch");
    if (cpu.timesIrqMs !== 0.75) throw new Error("CpuInfo.timesIrqMs mismatch");
}

export function main(): void {
    cpuFields();

    const first = new NetworkAddress("192.0.2.10", "255.255.255.0", "IPv4", "02:00:00:00:00:01", false, null);
    if (first.address !== "192.0.2.10") throw new Error("NetworkAddress.address mismatch");
    if (first.netmask !== "255.255.255.0") throw new Error("NetworkAddress.netmask mismatch");
    if (first.family !== "IPv4") throw new Error("NetworkAddress.family mismatch");
    if (first.mac !== "02:00:00:00:00:01") throw new Error("NetworkAddress.mac mismatch");
    if (first.internal !== false) throw new Error("NetworkAddress.internal mismatch");
    if (first.scopeId !== null) throw new Error("NetworkAddress.scopeId null mismatch");

    const second = new NetworkAddress("2001:db8::1", "ffff:ffff:ffff:ffff::", "IPv6", "02:00:00:00:00:02", true, 7);
    if (second.address !== "2001:db8::1") throw new Error("NetworkAddress second address mismatch");
    if (second.family !== "IPv6") throw new Error("NetworkAddress second family mismatch");
    if (second.internal !== true) throw new Error("NetworkAddress second internal mismatch");
    if (second.scopeId === null || second.scopeId !== 7) throw new Error("NetworkAddress.scopeId value mismatch");

    const addresses: NetworkAddress[] = [move(first), move(second)];
    const net = new NetworkInterface("test0", move(addresses));
    if (net.name !== "test0") throw new Error("NetworkInterface.name mismatch");
    if (net.addresses.len() !== 2) throw new Error("NetworkInterface.addresses count mismatch");
    if (net.addresses[0].address !== "192.0.2.10") throw new Error("NetworkInterface first address mismatch");
    if (net.addresses[1].address !== "2001:db8::1") throw new Error("NetworkInterface second address mismatch");

    let signals = new Map<string, int32>();
    signals.set("SIGTERM", 15);
    let errno = new Map<string, int32>();
    errno.set("ENOENT", 2);
    let priority = new Map<string, int32>();
    priority.set("PRIO_PROCESS", 0);
    const osConstants = new OsConstants(move(signals), move(errno), move(priority));
    const signalValue = osConstants.signals.get("SIGTERM");
    if (signalValue === null || signalValue !== 15) throw new Error("OsConstants.signals SIGTERM mismatch");
    const errnoValue = osConstants.errno.get("ENOENT");
    if (errnoValue === null || errnoValue !== 2) throw new Error("OsConstants.errno ENOENT mismatch");
    const priorityValue = osConstants.priority.get("PRIO_PROCESS");
    if (priorityValue === null || priorityValue !== 0) throw new Error("OsConstants.priority PRIO_PROCESS mismatch");

    const user = new UserInfo("alice", 1001, 1002, "/bin/zsh", "/home/alice");
    if (user.username !== "alice") throw new Error("UserInfo.username mismatch");
    if (user.uid !== 1001) throw new Error("UserInfo.uid mismatch");
    if (user.gid !== 1002) throw new Error("UserInfo.gid mismatch");
    if (user.shell === null || user.shell !== "/bin/zsh") throw new Error("UserInfo.shell mismatch");
    if (user.homedir !== "/home/alice") throw new Error("UserInfo.homedir mismatch");

    const userWithoutShell = new UserInfo("bob", 2001, 2002, null, "/srv/bob");
    if (userWithoutShell.username !== "bob") throw new Error("UserInfo second username mismatch");
    if (userWithoutShell.shell !== null) throw new Error("UserInfo second shell null mismatch");

    const currentPriority = getPriority(0);
    if (currentPriority < -20 || currentPriority > 19) throw new Error("getPriority(0) outside legal range [-20, 19]");

    stdout().write("os values ok\n");
}
