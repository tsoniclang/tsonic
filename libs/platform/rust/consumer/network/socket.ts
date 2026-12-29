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
import { describe, describePeer, restore } from "../bridge/values";
import {
    bind as bindSocket,
    connect as connectSocket,
    datagramPeer as selectPeer,
    name as socketName,
    receive as readPacket,
    send as writePacket,
} from "../bridge/socket";
import {
    reuse,
    ipv6Only,
    resetOnClose,
    noDelay,
    keepAlive,
    bufferSize as resize,
    timeToLive,
    broadcast,
    multicastLoopback,
    membership,
} from "../bridge/options";

export { open, listen, accept, finishConnect, halfClose, bufferSize } from "../bridge/direct";

export function bind(port: Endpoint, address: Address): void {
    bindSocket(port, describe(address));
}

export function connect(port: Endpoint, address: Address): boolean {
    return connectSocket(port, describe(address));
}

export function datagramPeer(port: Endpoint, address: Address | null): void {
    selectPeer(port, describePeer(address));
}

export function name(port: Endpoint, peer: boolean): Address {
    return restore(socketName(port, peer));
}

export function receive(port: Endpoint, data: mut<Slice<uint8>>): Packet | null {
    const packet = readPacket(port, data);
    if (packet === null) {
        return null;
    }
    return new Packet(restore(packet.source), packet.count);
}

export function send(port: Endpoint, data: Slice<uint8>, destination: Address | null): boolean {
    return writePacket(port, data, describePeer(destination));
}

export function setOption(port: Endpoint, request: Option): void {
    if (is<Reuse>(request)) {
        reuse(port, request.port);
    } else if (is<IPv6Only>(request)) {
        ipv6Only(port);
    } else if (is<ResetOnClose>(request)) {
        resetOnClose(port);
    } else if (is<NoDelay>(request)) {
        noDelay(port, request.enabled);
    } else if (is<KeepAlive>(request)) {
        keepAlive(port, request.enabled, request.milliseconds);
    } else if (is<BufferSize>(request)) {
        resize(port, request.send, request.bytes);
    } else if (is<TimeToLive>(request)) {
        timeToLive(port, request.multicast, request.hops);
    } else if (is<Broadcast>(request)) {
        broadcast(port, request.enabled);
    } else if (is<MulticastLoopback>(request)) {
        multicastLoopback(port, request.enabled);
    } else {
        membership(port, describe(request.group), describePeer(request.local), request.add);
    }
}
