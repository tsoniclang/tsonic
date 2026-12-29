import { Map } from "common:collections";
export class CpuInfo {
    readonly model: string;
    readonly speedMhz: uint32;
    readonly timesUserMs: float64;
    readonly timesNiceMs: float64;
    readonly timesSysMs: float64;
    readonly timesIdleMs: float64;
    readonly timesIrqMs: float64;

    constructor(
        model: string,
        speedMhz: uint32,
        timesUserMs: float64,
        timesNiceMs: float64,
        timesSysMs: float64,
        timesIdleMs: float64,
        timesIrqMs: float64
    ) {
        this.model = model;
        this.speedMhz = speedMhz;
        this.timesUserMs = timesUserMs;
        this.timesNiceMs = timesNiceMs;
        this.timesSysMs = timesSysMs;
        this.timesIdleMs = timesIdleMs;
        this.timesIrqMs = timesIrqMs;
    }
}

export class NetworkAddress {
    readonly address: string;
    readonly netmask: string;
    readonly family: string;
    readonly mac: string;
    readonly internal: boolean;
    readonly scopeId: uint32 | null;

    constructor(
        address: string,
        netmask: string,
        family: string,
        mac: string,
        internal: boolean,
        scopeId: uint32 | null
    ) {
        this.address = address;
        this.netmask = netmask;
        this.family = family;
        this.mac = mac;
        this.internal = internal;
        this.scopeId = scopeId;
    }
}

export class NetworkInterface {
    readonly name: string;
    readonly addresses: NetworkAddress[];

    constructor(name: string, addresses: owned<NetworkAddress[]>) {
        this.name = name;
        this.addresses = move(addresses);
    }
}

export class UserInfo {
    readonly username: string;
    readonly uid: int32;
    readonly gid: int32;
    readonly shell: string | null;
    readonly homedir: string;

    constructor(
        username: string,
        uid: int32,
        gid: int32,
        shell: string | null,
        homedir: string
    ) {
        this.username = username;
        this.uid = uid;
        this.gid = gid;
        this.shell = shell;
        this.homedir = homedir;
    }
}

export class OsConstants {
    readonly signals: Map<string, int32>;
    readonly errno: Map<string, int32>;
    readonly priority: Map<string, int32>;

    constructor(
        signals: owned<Map<string, int32>>,
        errno: owned<Map<string, int32>>,
        priority: owned<Map<string, int32>>
    ) {
        this.signals = move(signals);
        this.errno = move(errno);
        this.priority = move(priority);
    }
}
