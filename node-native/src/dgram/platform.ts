import { EventSubscription } from "../events";
import { emitError } from "../events/transport";
import { AddressFields } from "../net/addresses";
import { info } from "../net/options";
import { addressFamily, literal, lookup, NativeAddress } from "../network/address";
import {
    connectTo, NativeSocket, socketOpen, socketBind, socketClose, socketDelay, socketDisconnect,
    socketReuse, socketName, socketOnlyV6, socketFlag, socketTTL, socketSetBuffer, socketGetBuffer,
    socketMembership, socketSend, socketWritable
} from "../network/socket";
import { Endpoint, Message } from "./handles";
import { notify, receiving } from "./delivery";

export function createSocketNative(
    family: string, reuse: boolean | null, ipv6Only: boolean | null, receive: uint32 | null, send: uint32 | null
): Shared<Endpoint> {
    return new Shared<Endpoint>(new Endpoint(family === "udp6" ? 6 : 4, reuse ?? false, ipv6Only ?? false, receive, send));
}

function host(family: int32, local: boolean): string {
    if (family === 6) return local ? "::" : "::1";
    return local ? "0.0.0.0" : "127.0.0.1";
}

function bind(socket: Shared<Endpoint>, address: NativeAddress): NativeSocket {
    if (socket.value.current() !== null) throw new Error("ERR_SOCKET_ALREADY_BOUND: Socket is already bound");
    const native = socketOpen(socket.value.family, true);
    try {
        if (socket.value.reuse) socketReuse(native, false);
        if (socket.value.onlyV6 && socket.value.family === 6) socketOnlyV6(native, true);
        socketBind(native, address);
        const receive = socket.value.receiveSize;
        const send = socket.value.sendSize;
        if (receive !== null) socketSetBuffer(native, false, receive);
        if (send !== null) socketSetBuffer(native, true, send);
    } catch (error) {
        socketClose(native);
        throw move(error);
    }
    {
        using guard = socket.value.socket.lock();
        guard.value = native;
    }
    receiving(socket, native);
    return native;
}

function implicit(socket: Shared<Endpoint>): NativeSocket {
    const current = socket.value.current();
    if (current !== null) return current;
    const local = literal(host(socket.value.family, true), 0);
    if (local === null) throw new Error("EINVAL: Invalid local address");
    return bind(socket, local);
}

export async function bindNative(socket: Shared<Endpoint>, port: uint32, address: string | null): Task<void> {
    const owner = copy(socket);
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
    } finally { owner.value.binding.leave(ticket); }
}

async function ready(socket: owned<Shared<Endpoint>>): Task<NativeSocket> {
    const ticket = socket.value.binding.join();
    try {
        const pending = socket.value.binding.wait(ticket);
        if (pending !== null) await move(pending);
        return implicit(socket);
    } finally { socket.value.binding.leave(ticket); }
}

function portNumber(port: uint32): uint16 {
    if (port === 0) throw new Error("ERR_SOCKET_BAD_PORT: Port should be > 0 and < 65536");
    return uint16(port);
}

export async function connectNative(socket: Shared<Endpoint>, port: uint32, address: string | null): Task<void> {
    const owner = copy(socket);
    const family = owner.value.family;
    const number = portNumber(port);
    try {
        const current = owner.value.current();
        const native = current === null ? await ready(copy(owner)) : current;
        const choices = await lookup(address ?? host(family, false), number, family, true, 0);
        await connectTo(native, choices[0]);
    } catch (error) {
        emitError(owner.value.errors, error);
        throw move(error);
    }
    notify(owner.value.connected);
}

export function disconnectNative(socket: Shared<Endpoint>): void {
    socketDisconnect(socket.value.bound());
}

function fields(socket: Shared<Endpoint>, peer: boolean): AddressFields {
    const value = info(socketName(socket.value.bound(), peer));
    return { address: value.address, family: value.family, port: value.port };
}

export function boundFields(socket: Shared<Endpoint>): AddressFields {
    return fields(socket, false);
}

export function peerFields(socket: Shared<Endpoint>): AddressFields {
    return fields(socket, true);
}

async function queued(
    socket: owned<Shared<Endpoint>>, native: NativeSocket, message: owned<uint8[]>, destination: NativeAddress | null
): Task<void> {
    const target = destination;
    const size = int64(message.count);
    const ticket = socket.value.writing.join();
    socket.value.queued.store(socket.value.queued.load() + 1);
    socket.value.bytes.store(socket.value.bytes.load() + size);
    try {
        const pending = socket.value.writing.wait(ticket);
        if (pending === null) await socketWritable(native);
        else await move(pending);
        while (!socketSend(native, message, target)) await socketWritable(native);
    } finally {
        socket.value.queued.store(socket.value.queued.load() - 1);
        socket.value.bytes.store(socket.value.bytes.load() - size);
        socket.value.writing.leave(ticket);
    }
}

export async function sendNative(
    socket: Shared<Endpoint>, message: owned<uint8[]>, port: uint32 | null, address: string | null
): Task<uint32> {
    const owner = copy(socket);
    const size = message.count;
    const current = owner.value.current();
    const native = current === null ? await ready(copy(owner)) : current;
    let target: NativeAddress | null = null;
    if (port !== null) {
        const family = owner.value.family;
        const name = address ?? host(family, false);
        const number = portNumber(port);
        const direct = literal(name, number);
        if (direct !== null && addressFamily(direct) === family) target = direct;
        else {
            const choices = await lookup(name, number, family, true, 0);
            target = choices[0];
        }
    }
    if (!owner.value.writing.idle() || !socketSend(native, message, target)) {
        await queued(move(owner), native, move(message), target);
    }
    return size;
}

export async function closeSocket(socket: Shared<Endpoint>): Task<void> {
    const owner = copy(socket);
    owner.value.stop();
    await socketDelay(0);
    notify(owner.value.closing);
}

export function setTTLNative(socket: Shared<Endpoint>, ttl: uint32, multicast: boolean): void {
    socketTTL(socket.value.bound(), ttl, multicast);
}

export function setFlagNative(socket: Shared<Endpoint>, enabled: boolean, broadcast: boolean): void {
    socketFlag(socket.value.bound(), broadcast, enabled);
}

export function membershipNative(socket: Shared<Endpoint>, group: string, local: string | null, add: boolean): void {
    const target = literal(group, 0);
    if (target === null) throw new Error("EINVAL: Invalid multicast address");
    let address: NativeAddress | null = null;
    if (local !== null) {
        address = literal(local, 0);
        if (address === null) throw new Error("EINVAL: Invalid multicast interface");
    }
    socketMembership(implicit(socket), target, address, add);
}

function buffers(socket: Shared<Endpoint>): NativeSocket {
    const native = socket.value.current();
    if (native === null) throw new Error("ERR_SOCKET_BUFFER_SIZE: Bad file descriptor");
    return native;
}

export function setBufferSize(socket: Shared<Endpoint>, send: boolean, size: uint32): void {
    socketSetBuffer(buffers(socket), send, size);
}

export function bufferSize(socket: Shared<Endpoint>, send: boolean): uint32 {
    return socketGetBuffer(buffers(socket), send);
}

export function queueSize(socket: Shared<Endpoint>): int64 { return socket.value.bytes.load(); }
export function queueCount(socket: Shared<Endpoint>): uint32 { return socket.value.queued.load(); }
export function reference(socket: Shared<Endpoint>, enabled: boolean): void { }

export function listenMessage(socket: Shared<Endpoint>, handler: owned<Message>): origins<EventSubscription, handler> {
    return socket.value.messages.add(move(handler));
}

export function listenConnect(socket: Shared<Endpoint>, handler: owned<() => void>): origins<EventSubscription, handler> {
    return socket.value.connected.add(move(handler));
}

export function listenListening(socket: Shared<Endpoint>, handler: owned<() => void>): origins<EventSubscription, handler> {
    return socket.value.listening.add(move(handler));
}

export function listenError(socket: Shared<Endpoint>, handler: owned<(error: Error) => void>): origins<EventSubscription, handler> {
    return socket.value.errors.add(move(handler));
}

export function listenClose(socket: Shared<Endpoint>, handler: owned<() => void>): origins<EventSubscription, handler> {
    return socket.value.closing.add(move(handler));
}
