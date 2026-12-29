export class SocketStatus {
    closed: boolean;
    connecting: boolean;
    connected: boolean;
    pendingSends: uint32;

    constructor() {
        this.closed = false;
        this.connecting = false;
        this.connected = false;
        this.pendingSends = 0;
    }
}

export class RemoteInfo {
    readonly address: string;
    readonly family: string;
    readonly port: uint32;
    readonly size: uint32;

    constructor(address: string, family: string, port: uint32, size: uint32) {
        this.address = address;
        this.family = family;
        this.port = port;
        this.size = size;
    }
}

export class SocketOptions {
    family: string;
    reuseAddr: boolean | null;
    ipv6Only: boolean | null;
    recvBufferSize: uint32 | null;
    sendBufferSize: uint32 | null;

    constructor(family: string) {
        this.family = family;
        this.reuseAddr = null;
        this.ipv6Only = null;
        this.recvBufferSize = null;
        this.sendBufferSize = null;
    }
}
