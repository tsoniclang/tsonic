import type { Socket as NodeDgramSocket } from "dgram";
import { AddressFields } from "../net/addresses";
import { EventSubscription } from "../events";
import { RemoteInfo } from "./state";

declare function observeSocket(source: NodeDgramSocket, task: owned<Task<void>>, onFailure: owned<(error: Error) => void>): void;
export declare function createSocketNative(
    family: string,
    reuseAddr: boolean | null,
    ipv6Only: boolean | null,
    recvBufferSize: uint32 | null,
    sendBufferSize: uint32 | null
): NodeDgramSocket;
export declare function bindNative(socket: NodeDgramSocket, port: uint32, address: string | null): Task<void>;
export declare function setTTLNative(socket: NodeDgramSocket, ttl: uint32, multicast: boolean): void;
export declare function setFlagNative(socket: NodeDgramSocket, enabled: boolean, broadcast: boolean): void;
export declare function membershipNative(socket: NodeDgramSocket, group: string, local: string | null, add: boolean): void;
export declare function closeSocket(socket: NodeDgramSocket): Task<void>;
export declare function sendNative(
    socket: NodeDgramSocket,
    message: owned<uint8[]>,
    port: uint32 | null,
    address: string | null
): Task<uint32>;
export declare function connectNative(socket: NodeDgramSocket, port: uint32, address: string | null): Task<void>;
export declare function disconnectNative(socket: NodeDgramSocket): void;
export declare function boundFields(socket: NodeDgramSocket): AddressFields;
export declare function peerFields(socket: NodeDgramSocket): AddressFields;
declare function onMessageNative(
    socket: NodeDgramSocket,
    sink: owned<(message: Slice<uint8>, address: string, family: string, port: uint32, size: uint32) => void>
): origins<() => void, sink>;
declare function onConnectNative(
    socket: NodeDgramSocket,
    sink: owned<() => void>
): origins<() => void, sink>;
declare function onListeningNative(
    socket: NodeDgramSocket,
    sink: owned<() => void>
): origins<() => void, sink>;
declare function onErrorNative(
    socket: NodeDgramSocket,
    sink: owned<(error: Error) => void>
): origins<() => void, sink>;
declare function onCloseNative(
    socket: NodeDgramSocket,
    sink: owned<() => void>
): origins<() => void, sink>;
declare function emitSocketError(socket: NodeDgramSocket, error: Error): void;

function messageSink(
    native: NodeDgramSocket,
    handler: owned<(message: owned<uint8[]>, info: owned<RemoteInfo>) => Task<void>>
): origins<(message: Slice<uint8>, address: string, family: string, port: uint32, size: uint32) => void, handler> {
    const capturedNative = native;
    const callback = move(handler);
    return move((message: Slice<uint8>, address: string, family: string, port: uint32, size: uint32): void => {
        let payload: uint8[] = [];
        payload.reserve(message.count);
        for (let i: uint32 = 0; i < message.count; i += 1) {
            payload.add(message[i]);
        }
        const info = new RemoteInfo(address, family, port, size);
        try {
            const task = callback(move(payload), move(info));
            observeSocket(capturedNative, move(task), move((error: Error): void => {
                emitSocketError(capturedNative, error);
            }));
        } catch (error) {
            emitSocketError(capturedNative, error);
        }
    });
}

export function setBufferSize(socket: NodeDgramSocket, send: boolean, size: uint32): void {
    if (send) socket.setSendBufferSize(float64(size));
    else socket.setRecvBufferSize(float64(size));
}

export function bufferSize(socket: NodeDgramSocket, send: boolean): uint32 {
    return send ? uint32(socket.getSendBufferSize()) : uint32(socket.getRecvBufferSize());
}

export function queueSize(socket: NodeDgramSocket): int64 {
    return int64(socket.getSendQueueSize());
}

export function queueCount(socket: NodeDgramSocket): uint32 {
    return uint32(socket.getSendQueueCount());
}

export function reference(socket: NodeDgramSocket, enabled: boolean): void {
    if (enabled) socket.ref();
    else socket.unref();
}

export function listenMessage(socket: NodeDgramSocket, handler: owned<(message: owned<uint8[]>, info: owned<RemoteInfo>) => Task<void>>): origins<EventSubscription, handler> {
    const sink = messageSink(socket, move(handler));
    const remove = onMessageNative(socket, move(sink));
    return new EventSubscription(move(remove));
}

export function listenConnect(socket: NodeDgramSocket, handler: owned<() => void>): origins<EventSubscription, handler> {
    const remove = onConnectNative(socket, move(handler));
    return new EventSubscription(move(remove));
}

export function listenListening(socket: NodeDgramSocket, handler: owned<() => void>): origins<EventSubscription, handler> {
    const remove = onListeningNative(socket, move(handler));
    return new EventSubscription(move(remove));
}

export function listenError(socket: NodeDgramSocket, handler: owned<(error: Error) => void>): origins<EventSubscription, handler> {
    const remove = onErrorNative(socket, move(handler));
    return new EventSubscription(move(remove));
}

export function listenClose(socket: NodeDgramSocket, handler: owned<() => void>): origins<EventSubscription, handler> {
    const remove = onCloseNative(socket, move(handler));
    return new EventSubscription(move(remove));
}
