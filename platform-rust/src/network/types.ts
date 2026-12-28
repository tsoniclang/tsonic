import { ImplicitlyCopyable } from "lang:capabilities";

export class Address implements ImplicitlyCopyable {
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

export class Packet implements ImplicitlyCopyable {
    readonly source: Address;
    readonly count: uint32;

    constructor(source: Address, count: uint32) {
        this.source = source;
        this.count = count;
    }
}

export class Reuse implements ImplicitlyCopyable {
    readonly port: boolean;
    constructor(port: boolean) { this.port = port; }
}

export class IPv6Only implements ImplicitlyCopyable {}
export class ResetOnClose implements ImplicitlyCopyable {}

export class NoDelay implements ImplicitlyCopyable {
    readonly enabled: boolean;
    constructor(enabled: boolean) { this.enabled = enabled; }
}

export class KeepAlive implements ImplicitlyCopyable {
    readonly enabled: boolean;
    readonly milliseconds: uint32;

    constructor(enabled: boolean, milliseconds: uint32) {
        this.enabled = enabled;
        this.milliseconds = milliseconds;
    }
}

export class BufferSize implements ImplicitlyCopyable {
    readonly send: boolean;
    readonly bytes: uint32;

    constructor(send: boolean, bytes: uint32) {
        this.send = send;
        this.bytes = bytes;
    }
}

export class TimeToLive implements ImplicitlyCopyable {
    readonly multicast: boolean;
    readonly hops: uint32;

    constructor(multicast: boolean, hops: uint32) {
        this.multicast = multicast;
        this.hops = hops;
    }
}

export class Broadcast implements ImplicitlyCopyable {
    readonly enabled: boolean;
    constructor(enabled: boolean) { this.enabled = enabled; }
}

export class MulticastLoopback implements ImplicitlyCopyable {
    readonly enabled: boolean;
    constructor(enabled: boolean) { this.enabled = enabled; }
}

export class Membership implements ImplicitlyCopyable {
    readonly group: Address;
    readonly local: Address | null;
    readonly add: boolean;

    constructor(group: Address, local: Address | null, add: boolean) {
        this.group = group;
        this.local = local;
        this.add = add;
    }
}

export type Option = Reuse | IPv6Only | NoDelay | KeepAlive | ResetOnClose | BufferSize |
    TimeToLive | Broadcast | MulticastLoopback | Membership;
