import { Endpoint, ready, close, waitReady } from "platform:io";
import { read, write, wouldBlock } from "../io";
import {
    open, bind, listen, connect, finishConnect, accept, name, halfClose, datagramPeer,
    receive, send, setOption, bufferSize
} from "platform:network/socket";
import {
    Address, Packet, Option, TimeToLive, Membership, Reuse, IPv6Only, BufferSize,
    KeepAlive, NoDelay, ResetOnClose, Broadcast, MulticastLoopback
} from "platform:network/types";

export {
    Packet, TimeToLive, Membership, Reuse, IPv6Only, BufferSize,
    KeepAlive, NoDelay, ResetOnClose, Broadcast, MulticastLoopback
} from "platform:network/types";

export type Port = Endpoint;

export function openSocket(family: int32, datagram: boolean): Port {
    if (family !== 0 && family !== 4 && family !== 6) throw new Error("EINVAL: Unsupported address family");
    return open(family, datagram);
}

export function bindSocket(socket: Port, address: Address): void { bind(socket, address); }
export function socketName(socket: Port, peer: boolean): Address { return name(socket, peer); }
export function closeSocket(socket: Port): void { close(socket); }
export function socketIdle(socket: Port): boolean { return waitReady([socket], [false], 0).count === 0; }
export function listenOn(socket: Port, backlog: int32): void { listen(socket, backlog); }

export function configure(socket: Port, request: Option): void {
    if (is<TimeToLive>(request)) {
        if (request.hops > 255 || (!request.multicast && request.hops === 0)) throw new Error("EINVAL: Invalid time to live");
    }
    if (is<Membership>(request)) {
        const local = request.local;
        if (local !== null && local.family !== request.group.family) throw new Error("EINVAL: Mismatched address family");
    }
    setOption(socket, request);
}

export function bufferBytes(socket: Port, sending: boolean): uint32 {
    return bufferSize(socket, sending);
}

export async function connectTo(socket: Port, address: Address): Task<void> {
    if (connect(socket, address)) return;
    await ready(socket, true);
    finishConnect(socket);
}

export function selectPeer(socket: Port, peer: Address | null): void {
    datagramPeer(socket, peer);
}

export function tryAccept(listener: Port): Port | null {
    try { return accept(listener); }
    catch (error) {
        if (wouldBlock(error)) return null;
        throw move(error);
    }
}

export function waitPort(socket: Port, writing: boolean): Task<void> {
    return ready(socket, writing);
}

export function receivePacket(socket: Port): Packet | null {
    try { return receive(socket); }
    catch (error) {
        if (wouldBlock(error)) return null;
        throw move(error);
    }
}

export function sendPacket(socket: Port, data: Slice<uint8>, destination: Address | null): boolean {
    try { return send(socket, data, destination); }
    catch (error) {
        if (wouldBlock(error)) return false;
        throw move(error);
    }
}

export function endWriting(socket: Port): void { halfClose(socket); }

export async function readFrom(socket: Port, count: uint32): Task<uint8[] | null> {
    if (count === 0) return [];
    while (true) {
        const data = read(socket, count, null);
        if (data !== null) {
            if (data.count === 0) return null;
            return move(data);
        }
        await ready(socket, false);
    }
}

export async function discard(socket: Port): Task<void> {
    while (true) {
        await ready(socket, false);
        const data = read(socket, 16384, null);
        if (data !== null && data.count === 0) return;
    }
}

export async function writeTo(socket: Port, bytes: owned<uint8[]>): Task<void> {
    let offset: uint32 = 0;
    while (offset < bytes.count) {
        const sent = write(socket, bytes.slice(offset), null);
        if (sent === null) throw new Error("EPIPE: Broken pipe");
        if (sent > bytes.count - offset) throw new Error("Invalid write count");
        offset += sent;
        if (sent === 0) await ready(socket, true);
    }
}
