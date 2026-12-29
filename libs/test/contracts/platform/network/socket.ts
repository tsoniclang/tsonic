import { Endpoint } from "../io";
import {
    Address,
    Packet,
    Option,
    Reuse,
    IPv6Only,
    ResetOnClose,
    NoDelay,
    KeepAlive,
    BufferSize,
    TimeToLive,
    Broadcast,
    MulticastLoopback,
} from "./types";

function check(port: Endpoint): void {
    if (port.id < 0) {
        throw new Error("Closed endpoint");
    }
}

export function open(family: int32, datagram: boolean): Endpoint {
    if (!datagram) {
        throw new Error("Expected datagram");
    }
    return new Endpoint(family);
}

export function listen(port: Endpoint, backlog: int32): void {
    check(port);
    if (backlog < 0) {
        throw new Error("Invalid backlog");
    }
}

export function accept(port: Endpoint): Endpoint | null {
    check(port);
    return null;
}

export function finishConnect(port: Endpoint): void {
    check(port);
}
export function halfClose(port: Endpoint): void {
    check(port);
}

export function bufferSize(port: Endpoint, sending: boolean): uint32 {
    check(port);
    return sending ? 256 : 512;
}

export function bind(port: Endpoint, address: Address): void {
    check(port);
    if (address.text !== "lo" || address.port !== 65535) {
        throw new Error("Wrong bind");
    }
}

export function connect(port: Endpoint, address: Address): boolean {
    check(port);
    return address.scope === 4294967295;
}

export function datagramPeer(port: Endpoint, address: Address | null): void {
    check(port);
    if (address !== null && address.family !== 6) {
        throw new Error("Wrong family");
    }
}

export function name(port: Endpoint, peer: boolean): Address {
    check(port);
    return new Address(6, peer ? "lo" : "", 65535, 4294967295);
}

export function receive(port: Endpoint, data: mut<Slice<uint8>>): Packet | null {
    check(port);
    if (port.id === 0) {
        return null;
    }
    if (data.len() > 0) {
        data[0] = 237;
    }
    return new Packet(name(port, true), data.len());
}

export function send(port: Endpoint, data: Slice<uint8>, destination: Address | null): boolean {
    check(port);
    if (destination === null) {
        return data.len() === 0;
    }
    return data[0] === 237 && destination.port === 65535;
}

export function setOption(port: Endpoint, request: Option): void {
    check(port);
    let ok = false;
    if (is<Reuse>(request)) {
        ok = port.id === 1 && request.port;
    } else if (is<IPv6Only>(request)) {
        ok = port.id === 2;
    } else if (is<ResetOnClose>(request)) {
        ok = port.id === 3;
    } else if (is<NoDelay>(request)) {
        ok = port.id === 4 && !request.enabled;
    } else if (is<KeepAlive>(request)) {
        ok = port.id === 5 && request.enabled && request.milliseconds === 900;
    } else if (is<BufferSize>(request)) {
        ok = port.id === 6 && !request.send && request.bytes === 65536;
    } else if (is<TimeToLive>(request)) {
        ok = port.id === 7 && request.multicast && request.hops === 12;
    } else if (is<Broadcast>(request)) {
        ok = port.id === 8 && request.enabled;
    } else if (is<MulticastLoopback>(request)) {
        ok = port.id === 9 && !request.enabled;
    } else if (request.local === null) {
        ok = port.id === 10 && request.add && request.group.port === 65535;
    } else {
        ok = port.id === 11 && !request.add && request.local.scope === 4294967295;
    }
    if (!ok) {
        throw new Error("Wrong option");
    }
}
