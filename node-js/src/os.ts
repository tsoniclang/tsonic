import {
    HostConstantEntry_Object,
    HostConstantsSnapshot_Object,
    HostNetworkAddressSnapshot_Object,
    HostNetworkInterfaceSnapshot_Object,
    constantsSnapshot as jsConstantsSnapshot,
    networkInterfacesSnapshot as jsNetworkInterfacesSnapshot
} from "./os/host.js";
import {
    EOL as nodeEOL,
    arch as nodeArch,
    availableParallelism as nodeAvailableParallelism,
    cpus as nodeCpus,
    devNull as nodeDevNull,
    endianness as nodeEndianness,
    freemem as nodeFreemem,
    getPriority as nodeGetPriority,
    homedir as nodeHomedir,
    hostname as nodeHostname,
    loadavg as nodeLoadavg,
    machine as nodeMachine,
    platform as nodePlatform,
    release as nodeRelease,
    setPriority as nodeSetPriority,
    tmpdir as nodeTmpdir,
    totalmem as nodeTotalmem,
    type as nodeType,
    uptime as nodeUptime,
    userInfo as nodeUserInfo,
    version as nodeVersion
} from "os";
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

type ConstantEntry = { name: string, value: float64 };

type ConstantsSnapshot = {
    signals: ConstantEntry[],
    errno: ConstantEntry[],
    priority: ConstantEntry[]
};

type NetworkAddressSnapshot = {
    address: string,
    netmask: string,
    family: string,
    mac: string,
    internal: boolean,
    scopeId: float64 | null
};

type NetworkInterfaceSnapshot = {
    name: string,
    addresses: NetworkAddressSnapshot[]
};

function networkInterfacesSnapshot(): NetworkInterfaceSnapshot[] {
    return readNetworkInterfaceSnapshotList(jsNetworkInterfacesSnapshot());
}
function constantsSnapshot(): ConstantsSnapshot {
    return readConstantsSnapshot(jsConstantsSnapshot());
}

export function EOL(): string { return nodeEOL(); }

export function arch(): string { return nodeArch(); }

export function availableParallelism(): uint32 {
    return toUint32(
        nodeAvailableParallelism(),
        "ERR_OUT_OF_RANGE: The available parallelism must be between 0 and 4294967295"
    );
}

export function constants(): OsConstants {
    const snapshot = constantsSnapshot();
    return new OsConstants(
        toConstantMap(snapshot.signals),
        toConstantMap(snapshot.errno),
        toConstantMap(snapshot.priority)
    );
}

export function cpus(): CpuInfo[] {
    let result: CpuInfo[] = [];
    for (const info of nodeCpus()) {
        const times = info.times();
        result.add(new CpuInfo(
            info.model(),
            toUint32(info.speed(), "ERR_OUT_OF_RANGE: The CPU speed in MHz must be between 0 and 4294967295"),
            times.user(),
            times.nice(),
            times.sys(),
            times.idle(),
            times.irq()
        ));
    }
    return move(result);
}

export function devNull(): string { return nodeDevNull(); }

export function endianness(): string { return nodeEndianness(); }

export function freemem(): int64 {
    return toInt64Bytes(
        nodeFreemem(),
        "ERR_OUT_OF_RANGE: The free memory must be between 0 and 9007199254740991 bytes"
    );
}

export function getPriority(): int32 {
    return toInt32(
        nodeGetPriority(),
        "ERR_OUT_OF_RANGE: The priority must be between -2147483648 and 2147483647"
    );
}

export function getPriority(pid: int32): int32 {
    return toInt32(
        nodeGetPriority(float64(pid)),
        "ERR_OUT_OF_RANGE: The priority must be between -2147483648 and 2147483647"
    );
}

export function homedir(): string { return nodeHomedir(); }

export function hostname(): string { return nodeHostname(); }

export function loadavg(): float64[] { return nodeLoadavg(); }

export function machine(): string { return nodeMachine(); }

export function networkInterfaces(): NetworkInterface[] {
    const entries = networkInterfacesSnapshot();
    let result: NetworkInterface[] = [];
    for (const entry of entries) {
        let addresses: NetworkAddress[] = [];
        for (const address of entry.addresses) {
            let scopeId: uint32 | null = null;
            if (address.scopeId !== null) {
                scopeId = toUint32(
                    address.scopeId,
                    "ERR_OUT_OF_RANGE: The network scope ID must be between 0 and 4294967295"
                );
            }
            addresses.add(new NetworkAddress(
                address.address,
                address.netmask,
                address.family,
                address.mac,
                address.internal,
                scopeId
            ));
        }
        result.add(new NetworkInterface(entry.name, move(addresses)));
    }
    return move(result);
}

export function platform(): string { return nodePlatform(); }

export function release(): string { return nodeRelease(); }

export function setPriority(priority: int32): void {
    validatePriority(priority);
    nodeSetPriority(float64(priority));
}

export function setPriority(pid: int32, priority: int32): void {
    validatePriority(priority);
    nodeSetPriority(float64(pid), float64(priority));
}

export function tmpdir(): string { return nodeTmpdir(); }

export function totalmem(): int64 {
    return toInt64Bytes(
        nodeTotalmem(),
        "ERR_OUT_OF_RANGE: The total memory must be between 0 and 9007199254740991 bytes"
    );
}

export function type(): string { return nodeType(); }

export function uptime(): float64 { return nodeUptime(); }

export function userInfo(): UserInfo {
    const info = nodeUserInfo();
    return new UserInfo(
        info.username(),
        toInt32(
            info.uid(),
            "ERR_OUT_OF_RANGE: The user ID must be between -2147483648 and 2147483647"
        ),
        toInt32(
            info.gid(),
            "ERR_OUT_OF_RANGE: The group ID must be between -2147483648 and 2147483647"
        ),
        info.shell(),
        info.homedir()
    );
}

export function version(): string { return nodeVersion(); }

function toConstantMap(entries: ConstantEntry[]): Map<string, int32> {
    let result = new Map<string, int32>();
    for (const entry of entries) {
        result.set(entry.name, toInt32(entry.value, "ERR_OUT_OF_RANGE: A constant does not fit in int32"));
    }
    return move(result);
}

function toInt32(value: float64, message: string): int32 {
    if (!(value >= -2147483648.0 && value <= 2147483647.0)) {
        throw new Error(message);
    }
    return int32(value);
}

function toInt64Bytes(value: float64, message: string): int64 {
    if (!(value >= 0.0 && value <= 9007199254740991.0)) {
        throw new Error(message);
    }
    return int64(value);
}

function toUint32(value: float64, message: string): uint32 {
    if (!(value >= 0.0 && value <= 4294967295.0)) {
        throw new Error(message);
    }
    return uint32(value);
}

function validatePriority(priority: int32): void {
    if (priority < -20 || priority > 19) {
        throw new Error("ERR_OUT_OF_RANGE: The priority must be between -20 and 19");
    }
}

function readNetworkAddressSnapshot(item: HostNetworkAddressSnapshot_Object): NetworkAddressSnapshot {
    return {
        address: item.address(),
        netmask: item.netmask(),
        family: item.family(),
        mac: item.mac(),
        internal: item.internal(),
        scopeId: item.scopeId()
    };
}

function readNetworkAddressSnapshotList(items: HostNetworkAddressSnapshot_Object[]): NetworkAddressSnapshot[] {
    let result: NetworkAddressSnapshot[] = [];
    result.reserve(items.count);
    for (const item of items) result.add(readNetworkAddressSnapshot(item));
    return move(result);
}

function readNetworkInterfaceSnapshot(item: HostNetworkInterfaceSnapshot_Object): NetworkInterfaceSnapshot {
    return {
        name: item.name(),
        addresses: readNetworkAddressSnapshotList(item.addresses())
    };
}

function readNetworkInterfaceSnapshotList(items: HostNetworkInterfaceSnapshot_Object[]): NetworkInterfaceSnapshot[] {
    let result: NetworkInterfaceSnapshot[] = [];
    result.reserve(items.count);
    for (const item of items) result.add(readNetworkInterfaceSnapshot(item));
    return move(result);
}

function readConstantEntry(item: HostConstantEntry_Object): ConstantEntry {
    return {
        name: item.name(),
        value: item.value()
    };
}

function readConstantEntryList(items: HostConstantEntry_Object[]): ConstantEntry[] {
    let result: ConstantEntry[] = [];
    result.reserve(items.count);
    for (const item of items) result.add(readConstantEntry(item));
    return move(result);
}

function readConstantsSnapshot(item: HostConstantsSnapshot_Object): ConstantsSnapshot {
    return {
        signals: readConstantEntryList(item.signals()),
        errno: readConstantEntryList(item.errno()),
        priority: readConstantEntryList(item.priority())
    };
}
