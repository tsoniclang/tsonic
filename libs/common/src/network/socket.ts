import { Mutex } from "../mutex";
import { executor, slot } from "../threads";
import { Copy } from "lang:capabilities";

import { type Endpoint, close, waitReady } from "platform:io";
import { ready } from "../executor/broker";
import { uncaught } from "../tasks";
import { read, write, wouldBlock } from "../io";
import {
    open,
    bind,
    listen,
    connect,
    finishConnect,
    accept,
    name,
    halfClose,
    datagramPeer,
    receive,
    send,
    setOption,
    bufferSize,
} from "platform:network/socket";
import type { Address, Packet, Option, TimeToLive, Membership } from "platform:network/types";

export {
    Packet,
    TimeToLive,
    Membership,
    Reuse,
    IPv6Only,
    BufferSize,
    KeepAlive,
    NoDelay,
    ResetOnClose,
    Broadcast,
    MulticastLoopback,
} from "platform:network/types";

class Ids {
    readonly next: Mutex<uint64>;
    constructor() {
        this.next = new Mutex<uint64>(0);
    }
}

export class Port implements Copy {
    readonly endpoint: Endpoint;
    readonly number: uint64;

    constructor(endpoint: Endpoint, number: uint64) {
        this.endpoint = endpoint;
        this.number = number;
    }

    matches(other: Port | null): boolean {
        return other !== null && this.number === other.number;
    }
}

function publish(endpoint: Endpoint): Port {
    try {
        const ids = slot<Ids>(executor, () => new Ids());
        let guard = ids.value.next.lock();
        if (guard.value === 18446744073709551615) {
            throw new Error("EOVERFLOW: Socket identities exhausted");
        }
        guard.value += 1;
        return new Port(endpoint, guard.value);
    } catch (error) {
        close(endpoint);
        throw move(error);
    }
}

export function openSocket(family: int32, datagram: boolean): Port {
    if (family !== 0 && family !== 4 && family !== 6) {
        throw new Error("EINVAL: Unsupported address family");
    }
    return publish(open(family, datagram));
}

export function bindSocket(socket: Port, address: Address): void {
    bind(socket.endpoint, address);
}
export function socketName(socket: Port, peer: boolean): Address {
    return name(socket.endpoint, peer);
}
export function closeSocket(socket: Port): void {
    close(socket.endpoint);
}

export function retireSocket(socket: Port | null): void {
    if (socket === null) {
        return;
    }
    try {
        closeSocket(socket);
    } catch (error) {
        uncaught(move(error));
    }
}

export function socketIdle(socket: Port): boolean {
    return waitReady([socket.endpoint], [false], 0).len() === 0;
}
export function listenOn(socket: Port, backlog: int32): void {
    listen(socket.endpoint, backlog);
}

export function configure(socket: Port, request: Option): void {
    if (is<TimeToLive>(request)) {
        if (request.hops > 255 || (!request.multicast && request.hops === 0)) {
            throw new Error("EINVAL: Invalid time to live");
        }
    }
    if (is<Membership>(request)) {
        const local = request.local;
        if (local !== null && local.family !== request.group.family) {
            throw new Error("EINVAL: Mismatched address family");
        }
    }
    setOption(socket.endpoint, request);
}

export function bufferBytes(socket: Port, sending: boolean): uint32 {
    return bufferSize(socket.endpoint, sending);
}

export async function connectTo(socket: Port, address: Address): Task<void> {
    try {
        if (connect(socket.endpoint, address)) {
            return;
        }
    } catch (error) {
        if (!wouldBlock(error)) {
            throw move(error);
        }
    }
    await ready(socket.endpoint, true);
    finishConnect(socket.endpoint);
}

export function selectPeer(socket: Port, peer: Address | null): void {
    datagramPeer(socket.endpoint, peer);
}

export function tryAccept(listener: Port): Port | null {
    let accepted: Endpoint | null = null;
    try {
        accepted = accept(listener.endpoint);
    } catch (error) {
        if (wouldBlock(error)) {
            return null;
        }
        throw move(error);
    }
    return accepted === null ? null : publish(accepted);
}

export function waitPort(socket: Port, writing: boolean): Task<void> {
    return ready(socket.endpoint, writing);
}

export function receivePacket(socket: Port, data: mut<Slice<uint8>>): Packet | null {
    if (data.len() === 0) {
        throw new Error("EINVAL: No datagram space");
    }
    try {
        const packet = receive(socket.endpoint, data);
        if (packet !== null && packet.count > data.len()) {
            throw new Error("Datagram exceeded destination");
        }
        return move(packet);
    } catch (error) {
        if (wouldBlock(error)) {
            return null;
        }
        throw move(error);
    }
}

export function sendPacket(socket: Port, data: Slice<uint8>, destination: Address | null): boolean {
    try {
        return send(socket.endpoint, data, destination);
    } catch (error) {
        if (wouldBlock(error)) {
            return false;
        }
        throw move(error);
    }
}

export function endWriting(socket: Port): void {
    halfClose(socket.endpoint);
}

export async function readFrom(socket: Port, count: uint32): Task<uint8[] | null> {
    if (count === 0) {
        return [];
    }
    let data: uint8[] = [];
    data.resize(count, 0);
    while (true) {
        const used = read(socket.endpoint, data, null);
        if (used !== null) {
            if (used === 0) {
                return null;
            }
            data.resize(used, 0);
            return move(data);
        }
        await ready(socket.endpoint, false);
    }
}

export async function discard(socket: Port): Task<void> {
    let data: uint8[] = [];
    data.resize(16384, 0);
    while (true) {
        await ready(socket.endpoint, false);
        const used = read(socket.endpoint, data, null);
        if (used === null) {
            continue;
        }
        if (used === 0) {
            return;
        }
    }
}

export async function writeTo(socket: Port, bytes: owned<uint8[]>): Task<void> {
    let offset: uint32 = 0;
    while (offset < bytes.len()) {
        const sent = write(socket.endpoint, bytes.slice(offset), null);
        if (sent === null) {
            throw new Error("EPIPE: Broken pipe");
        }
        if (sent > bytes.len() - offset) {
            throw new Error("Invalid write count");
        }
        offset += sent;
        if (sent === 0) {
            await ready(socket.endpoint, true);
        }
    }
}
