import { Copy } from "lang:capabilities";

export class Address implements Copy {
    readonly family: int32;
    readonly text: string;
    readonly port: uint16;
    readonly scope: uint32;

    constructor(family: int32, text: string, port: uint16, scope: uint32) {
        this.family = family;
        this.text = text;
        this.port = port;
        this.scope = scope;
    }
}

export class Packet implements Copy {
    readonly source: Address;
    readonly count: uint32;

    constructor(source: Address, count: uint32) {
        this.source = source;
        this.count = count;
    }
}

export class Reuse implements Copy {
    readonly port: boolean;
    constructor(port: boolean) {
        this.port = port;
    }
}

export class IPv6Only implements Copy {}
export class ResetOnClose implements Copy {}

export class NoDelay implements Copy {
    readonly enabled: boolean;
    constructor(enabled: boolean) {
        this.enabled = enabled;
    }
}

export class KeepAlive implements Copy {
    readonly enabled: boolean;
    readonly milliseconds: uint32;

    constructor(enabled: boolean, milliseconds: uint32) {
        this.enabled = enabled;
        this.milliseconds = milliseconds;
    }
}

export class BufferSize implements Copy {
    readonly send: boolean;
    readonly bytes: uint32;

    constructor(send: boolean, bytes: uint32) {
        this.send = send;
        this.bytes = bytes;
    }
}

export class TimeToLive implements Copy {
    readonly multicast: boolean;
    readonly hops: uint32;

    constructor(multicast: boolean, hops: uint32) {
        this.multicast = multicast;
        this.hops = hops;
    }
}

export class Broadcast implements Copy {
    readonly enabled: boolean;
    constructor(enabled: boolean) {
        this.enabled = enabled;
    }
}

export class MulticastLoopback implements Copy {
    readonly enabled: boolean;
    constructor(enabled: boolean) {
        this.enabled = enabled;
    }
}

export class Membership implements Copy {
    readonly group: Address;
    readonly local: Address | null;
    readonly add: boolean;

    constructor(group: Address, local: Address | null, add: boolean) {
        this.group = group;
        this.local = local;
        this.add = add;
    }
}

export type Option =
    | Reuse
    | IPv6Only
    | NoDelay
    | KeepAlive
    | ResetOnClose
    | BufferSize
    | TimeToLive
    | Broadcast
    | MulticastLoopback
    | Membership;
