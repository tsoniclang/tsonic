import { Rc } from "common:rc";
import { EventSubscription } from "../events";
import { emitError } from "../events/transport";
import { AddressFields } from "../net/addresses";
import { info } from "../net/options";
import { Address, literal, lookup } from "common:network/address";
import {
    Port,
    openSocket,
    closeSocket as releasePort,
    waitPort,
    bindSocket,
    selectPeer,
    socketName,
    configure,
    bufferBytes,
    sendPacket,
    BufferSize,
    Reuse,
    IPv6Only,
    TimeToLive,
    Membership,
    Broadcast,
    MulticastLoopback,
} from "common:network/socket";
import { delay } from "common:network/turns";
import { Endpoint, Message } from "./handles";
import { notify, receiving } from "./delivery";

export function createSocketNative(
    family: string,
    reuse: boolean | null,
    ipv6Only: boolean | null,
    receive: uint32 | null,
    send: uint32 | null,
): Rc<Endpoint> {
    return new Rc<Endpoint>(new Endpoint(family === "udp6" ? 6 : 4, reuse ?? false, ipv6Only ?? false, receive, send));
}

function host(family: int32, local: boolean): string {
    if (family === 6) {
        return local ? "::" : "::1";
    }
    return local ? "0.0.0.0" : "127.0.0.1";
}

function bind(socket: Rc<Endpoint>, address: Address): Port {
    if (socket.value.current() !== null) {
        throw new Error("ERR_SOCKET_ALREADY_BOUND: Socket is already bound");
    }
    const native = openSocket(socket.value.family, true);
    try {
        if (socket.value.reuse) {
            configure(native, new Reuse(false));
        }
        if (socket.value.onlyV6 && socket.value.family === 6) {
            configure(native, new IPv6Only());
        }
        bindSocket(native, address);
        const receive = socket.value.receiveSize;
        const send = socket.value.sendSize;
        if (receive !== null) {
            configure(native, new BufferSize(false, receive));
        }
        if (send !== null) {
            configure(native, new BufferSize(true, send));
        }
    } catch (error) {
        releasePort(native);
        throw move(error);
    }
    {
        let guard = socket.value.socket.lock();
        guard.value = native;
    }
    receiving(socket, native);
    return native;
}

function implicit(socket: Rc<Endpoint>): Port {
    const current = socket.value.current();
    if (current !== null) {
        return current;
    }
    const local = literal(host(socket.value.family, true), 0);
    if (local === null) {
        throw new Error("EINVAL: Invalid local address");
    }
    return bind(socket, local);
}

export async function bindNative(socket: Rc<Endpoint>, port: uint32, address: string | null): Task<void> {
    const owner = socket.clone();
    const family = owner.value.family;
    if (owner.value.current() !== null || !owner.value.binding.idle()) {
        throw new Error("ERR_SOCKET_ALREADY_BOUND: Socket is already bound");
    }
    const ticket = owner.value.binding.join();
    try {
        const choices = await lookup(address ?? host(family, true), uint16(port), family, true, 0);
        bind(owner, choices[0]);
    } catch (error) {
        emitError(owner.value.errors, error);
        throw move(error);
    } finally {
        owner.value.binding.leave(ticket);
    }
}

async function ready(socket: owned<Rc<Endpoint>>): Task<Port> {
    const ticket = socket.value.binding.join();
    try {
        const pending = socket.value.binding.wait(ticket);
        if (pending !== null) {
            await move(pending);
        }
        return implicit(socket);
    } finally {
        socket.value.binding.leave(ticket);
    }
}

function portNumber(port: uint32): uint16 {
    if (port === 0) {
        throw new Error("ERR_SOCKET_BAD_PORT: Port should be > 0 and < 65536");
    }
    return uint16(port);
}

export async function connectNative(socket: Rc<Endpoint>, port: uint32, address: string | null): Task<void> {
    const owner = socket.clone();
    const family = owner.value.family;
    const number = portNumber(port);
    try {
        const current = owner.value.current();
        const native = current === null ? await ready(owner.clone()) : current;
        const choices = await lookup(address ?? host(family, false), number, family, true, 0);
        selectPeer(native, choices[0]);
    } catch (error) {
        emitError(owner.value.errors, error);
        throw move(error);
    }
    notify(owner.value.connected);
}

export function disconnectNative(socket: Rc<Endpoint>): void {
    selectPeer(socket.value.bound(), null);
}

function fields(socket: Rc<Endpoint>, peer: boolean): AddressFields {
    const value = info(socketName(socket.value.bound(), peer));
    return { address: value.address, family: value.family, port: value.port };
}

export function boundFields(socket: Rc<Endpoint>): AddressFields {
    return fields(socket, false);
}

export function peerFields(socket: Rc<Endpoint>): AddressFields {
    return fields(socket, true);
}

async function queued(
    socket: owned<Rc<Endpoint>>,
    native: Port,
    message: owned<uint8[]>,
    destination: Address | null,
): Task<void> {
    const target = destination;
    const size = int64(message.len());
    const ticket = socket.value.writing.join();
    socket.value.queued.store(socket.value.queued.load() + 1);
    socket.value.bytes.store(socket.value.bytes.load() + size);
    try {
        const pending = socket.value.writing.wait(ticket);
        if (pending === null) {
            await waitPort(native, true);
        } else {
            await move(pending);
        }
        while (!sendPacket(native, message, target)) {
            await waitPort(native, true);
        }
    } finally {
        socket.value.queued.store(socket.value.queued.load() - 1);
        socket.value.bytes.store(socket.value.bytes.load() - size);
        socket.value.writing.leave(ticket);
    }
}

export async function sendNative(
    socket: Rc<Endpoint>,
    message: owned<uint8[]>,
    port: uint32 | null,
    address: string | null,
): Task<uint32> {
    const owner = socket.clone();
    const size = message.len();
    const current = owner.value.current();
    const native = current === null ? await ready(owner.clone()) : current;
    let target: Address | null = null;
    if (port !== null) {
        const family = owner.value.family;
        const name = address ?? host(family, false);
        const number = portNumber(port);
        const direct = literal(name, number);
        if (direct !== null && direct.family === family) {
            target = direct;
        } else {
            const choices = await lookup(name, number, family, true, 0);
            target = choices[0];
        }
    }
    if (!owner.value.writing.idle() || !sendPacket(native, message, target)) {
        await queued(move(owner), native, move(message), target);
    }
    return size;
}

export async function closeSocket(socket: Rc<Endpoint>): Task<void> {
    const owner = socket.clone();
    owner.value.stop();
    await delay(0);
    notify(owner.value.closing);
}

export function setTTLNative(socket: Rc<Endpoint>, ttl: uint32, multicast: boolean): void {
    configure(socket.value.bound(), new TimeToLive(multicast, ttl));
}

export function setFlagNative(socket: Rc<Endpoint>, enabled: boolean, broadcast: boolean): void {
    if (broadcast) {
        configure(socket.value.bound(), new Broadcast(enabled));
    } else {
        configure(socket.value.bound(), new MulticastLoopback(enabled));
    }
}

export function membershipNative(socket: Rc<Endpoint>, group: string, local: string | null, add: boolean): void {
    const target = literal(group, 0);
    if (target === null) {
        throw new Error("EINVAL: Invalid multicast address");
    }
    let address: Address | null = null;
    if (local !== null) {
        address = literal(local, 0);
        if (address === null) {
            throw new Error("EINVAL: Invalid multicast interface");
        }
    }
    configure(implicit(socket), new Membership(target, address, add));
}

function buffers(socket: Rc<Endpoint>): Port {
    const native = socket.value.current();
    if (native === null) {
        throw new Error("ERR_SOCKET_BUFFER_SIZE: Bad file descriptor");
    }
    return native;
}

export function setBufferSize(socket: Rc<Endpoint>, send: boolean, size: uint32): void {
    configure(buffers(socket), new BufferSize(send, size));
}

export function bufferSize(socket: Rc<Endpoint>, send: boolean): uint32 {
    return bufferBytes(buffers(socket), send);
}

export function queueSize(socket: Rc<Endpoint>): int64 {
    return socket.value.bytes.load();
}
export function queueCount(socket: Rc<Endpoint>): uint32 {
    return socket.value.queued.load();
}
export function reference(socket: Rc<Endpoint>, enabled: boolean): void {}

export function listenMessage(socket: Rc<Endpoint>, handler: owned<Message>): origins<EventSubscription, handler> {
    return socket.value.messages.add(move(handler));
}

export function listenConnect(socket: Rc<Endpoint>, handler: owned<() => void>): origins<EventSubscription, handler> {
    return socket.value.connected.add(move(handler));
}

export function listenListening(socket: Rc<Endpoint>, handler: owned<() => void>): origins<EventSubscription, handler> {
    return socket.value.listening.add(move(handler));
}

export function listenError(
    socket: Rc<Endpoint>,
    handler: owned<(error: Error) => void>,
): origins<EventSubscription, handler> {
    return socket.value.errors.add(move(handler));
}

export function listenClose(socket: Rc<Endpoint>, handler: owned<() => void>): origins<EventSubscription, handler> {
    return socket.value.closing.add(move(handler));
}
