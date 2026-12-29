import { uint32From } from "common:numbers/exact";
import {
    HostAddressFields_Object,
    bindNative as jsBindNative,
    boundFields as jsBoundFields,
    connectNative as jsConnectNative,
    createSocketNative as jsCreateSocketNative,
    emitSocketError,
    observeSocket,
    onCloseNative,
    onConnectNative,
    onErrorNative,
    onListeningNative,
    onMessageNative as jsOnMessageNative,
    peerFields as jsPeerFields,
    sendNative as jsSendNative,
    setTTLNative as jsSetTTLNative,
} from "./platform-host.js";
export { closeSocket, disconnectNative, membershipNative, setFlagNative } from "./platform-host.js";
import type { Socket as NodeDgramSocket } from "dgram";
import { AddressFields } from "../net/addresses";
import { EventSubscription } from "../events";
import { RemoteInfo } from "./state";

export function createSocketNative(
    family: string,
    reuseAddr: boolean | null,
    ipv6Only: boolean | null,
    recvBufferSize: uint32 | null,
    sendBufferSize: uint32 | null,
): NodeDgramSocket {
    return jsCreateSocketNative(
        family,
        reuseAddr,
        ipv6Only,
        sendUint32OrNull(recvBufferSize),
        sendUint32OrNull(sendBufferSize),
    );
}
export function bindNative(socket: NodeDgramSocket, port: uint32, address: string | null): Task<void> {
    return jsBindNative(socket, float64(port), address);
}
export function setTTLNative(socket: NodeDgramSocket, ttl: uint32, multicast: boolean): void {
    jsSetTTLNative(socket, float64(ttl), multicast);
}

export async function sendNative(
    socket: NodeDgramSocket,
    message: owned<uint8[]>,
    port: uint32 | null,
    address: string | null,
): Task<uint32> {
    const result = await jsSendNative(socket, message, sendUint32OrNull(port), address);
    return uint32From(result);
}
export function connectNative(socket: NodeDgramSocket, port: uint32, address: string | null): Task<void> {
    return jsConnectNative(socket, float64(port), address);
}

export function boundFields(socket: NodeDgramSocket): AddressFields {
    return readAddressFields(jsBoundFields(socket));
}
export function peerFields(socket: NodeDgramSocket): AddressFields {
    return readAddressFields(jsPeerFields(socket));
}
function onMessageNative(
    socket: NodeDgramSocket,
    sink: owned<(message: Slice<uint8>, address: string, family: string, port: uint32, size: uint32) => void>,
): origins<() => void, sink> {
    const stored = move(sink);
    return jsOnMessageNative(
        socket,
        move((message, address, family, port, size) =>
            stored(message, address, family, uint32From(port), uint32From(size)),
        ),
    );
}

function messageSink(
    native: NodeDgramSocket,
    handler: owned<(message: owned<uint8[]>, info: owned<RemoteInfo>) => Task<void>>,
): origins<(message: Slice<uint8>, address: string, family: string, port: uint32, size: uint32) => void, handler> {
    const capturedNative = native;
    const callback = move(handler);
    return move((message: Slice<uint8>, address: string, family: string, port: uint32, size: uint32): void => {
        let payload: uint8[] = [];
        payload.reserve(message.len());
        for (let i: uint32 = 0; i < message.len(); i += 1) {
            payload.push(message[i]);
        }
        const info = new RemoteInfo(address, family, port, size);
        try {
            const task = callback(move(payload), move(info));
            observeSocket(
                capturedNative,
                move(task),
                move((error: Error): void => {
                    emitSocketError(capturedNative, error);
                }),
            );
        } catch (error) {
            emitSocketError(capturedNative, error);
        }
    });
}

export function setBufferSize(socket: NodeDgramSocket, send: boolean, size: uint32): void {
    if (send) {
        socket.setSendBufferSize(float64(size));
    } else {
        socket.setRecvBufferSize(float64(size));
    }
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
    if (enabled) {
        socket.ref();
    } else {
        socket.unref();
    }
}

export function listenMessage(
    socket: NodeDgramSocket,
    handler: owned<(message: owned<uint8[]>, info: owned<RemoteInfo>) => Task<void>>,
): origins<EventSubscription, handler> {
    const sink = messageSink(socket, move(handler));
    const remove = onMessageNative(socket, move(sink));
    return new EventSubscription(move(remove));
}

export function listenConnect(
    socket: NodeDgramSocket,
    handler: owned<() => void>,
): origins<EventSubscription, handler> {
    const remove = onConnectNative(socket, move(handler));
    return new EventSubscription(move(remove));
}

export function listenListening(
    socket: NodeDgramSocket,
    handler: owned<() => void>,
): origins<EventSubscription, handler> {
    const remove = onListeningNative(socket, move(handler));
    return new EventSubscription(move(remove));
}

export function listenError(
    socket: NodeDgramSocket,
    handler: owned<(error: Error) => void>,
): origins<EventSubscription, handler> {
    const remove = onErrorNative(socket, move(handler));
    return new EventSubscription(move(remove));
}

export function listenClose(socket: NodeDgramSocket, handler: owned<() => void>): origins<EventSubscription, handler> {
    const remove = onCloseNative(socket, move(handler));
    return new EventSubscription(move(remove));
}

function sendUint32OrNull(item: uint32 | null): float64 | null {
    if (item === null) {
        return null;
    }
    return float64(item);
}

function readAddressFields(item: HostAddressFields_Object): AddressFields {
    return {
        address: item.address(),
        family: item.family(),
        port: uint32From(item.port()),
    };
}
