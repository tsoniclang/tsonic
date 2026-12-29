import { RemoteInfo, Socket, SocketOptions, createSocket } from "node:dgram";

export async function main(): Task<void> {
    const socket = createSocket("udp4");
    socket.unref();
    socket.ref();
    await socket.close();
}

// The checker validates these calls without executing host operations.

function observe<T>(value: T): void {}

function checkRemoteInfoFields(subject: RemoteInfo): void {
    observe(subject.address);
    observe(subject.family);
    observe(subject.port);
    observe(subject.size);
}

function checkRemoteInfoConstruction(address: string, family: string, port: uint32, size: uint32): void {
    new RemoteInfo(address, family, port, size);
}

function checkSocketBind(subject: Socket, port: uint32): void {
    subject.bind(port);
}
function checkSocketConnect(subject: Socket, port: uint32): void {
    subject.connect(port);
}
function checkSocketDisconnect(subject: Socket): void {
    subject.disconnect();
}
function checkSocketAddress(subject: Socket): void {
    subject.address();
}
function checkSocketRemoteAddress(subject: Socket): void {
    subject.remoteAddress();
}
function checkSocketSend(subject: Socket, message: owned<uint8[]>): void {
    subject.send(move(message));
}
function checkSocketSendText(subject: Socket, message: string): void {
    subject.sendText(message);
}
function checkSocketClose(subject: Socket): void {
    subject.close();
}
function checkSocketIsClosed(subject: Socket): void {
    subject.isClosed();
}
function checkSocketSetBroadcast(subject: Socket, flag: boolean): void {
    subject.setBroadcast(flag);
}
function checkSocketSetTTL(subject: Socket, ttl: uint32): void {
    subject.setTTL(ttl);
}
function checkSocketSetMulticastTTL(subject: Socket, ttl: uint32): void {
    subject.setMulticastTTL(ttl);
}

function checkSocketSetMulticastLoopback(subject: Socket, flag: boolean): void {
    subject.setMulticastLoopback(flag);
}

function checkSocketAddMembership(subject: Socket, multicastAddress: string): void {
    subject.addMembership(multicastAddress);
}

function checkSocketDropMembership(subject: Socket, multicastAddress: string): void {
    subject.dropMembership(multicastAddress);
}

function checkSocketSetRecvBufferSize(subject: Socket, size: uint32): void {
    subject.setRecvBufferSize(size);
}
function checkSocketGetRecvBufferSize(subject: Socket): void {
    subject.getRecvBufferSize();
}
function checkSocketSetSendBufferSize(subject: Socket, size: uint32): void {
    subject.setSendBufferSize(size);
}
function checkSocketGetSendBufferSize(subject: Socket): void {
    subject.getSendBufferSize();
}
function checkSocketGetSendQueueSize(subject: Socket): void {
    subject.getSendQueueSize();
}
function checkSocketGetSendQueueCount(subject: Socket): void {
    subject.getSendQueueCount();
}
function checkSocketRef(subject: Socket): void {
    subject.ref();
}
function checkSocketUnref(subject: Socket): void {
    subject.unref();
}

function checkSocketOnMessage(
    subject: Socket,
    handler: owned<(message: owned<uint8[]>, info: owned<RemoteInfo>) => Task<void>>,
): void {
    subject.onMessage(move(handler));
}

function checkSocketOnConnect(subject: Socket, handler: owned<() => void>): void {
    subject.onConnect(move(handler));
}

function checkSocketOnListening(subject: Socket, handler: owned<() => void>): void {
    subject.onListening(move(handler));
}

function checkSocketOnError(subject: Socket, handler: owned<(error: Error) => void>): void {
    subject.onError(move(handler));
}

function checkSocketOnClose(subject: Socket, handler: owned<() => void>): void {
    subject.onClose(move(handler));
}

function checkSocketOptionsFields(subject: SocketOptions): void {
    observe(subject.family);
    observe(subject.reuseAddr);
    observe(subject.ipv6Only);
    observe(subject.recvBufferSize);
    observe(subject.sendBufferSize);
}

function checkSocketOptionsConstruction(family: string): void {
    new SocketOptions(family);
}
function checkCreateSocket(family: string): void {
    createSocket(family);
}
