import { Mutex } from "common:mutex";
import { Rc } from "common:rc";
import { Buffer } from "./buffer";
import {
    createSocketNative,
    bindNative,
    setTTLNative,
    setFlagNative,
    membershipNative,
    closeSocket,
    sendNative,
    connectNative,
    disconnectNative,
    boundFields,
    peerFields,
    setBufferSize,
    bufferSize,
    queueSize,
    queueCount,
    reference,
    listenMessage,
    listenConnect,
    listenListening,
    listenError,
    listenClose,
} from "./dgram/platform";
import { AddressInfo, checkPort } from "./net/addresses";
import { EventSubscription } from "./events";
import { SocketHandle } from "./dgram/handles";
import { Wake } from "common:tasks/completion";
import { RemoteInfo, SocketOptions, SocketStatus } from "./dgram/state";

export { RemoteInfo, SocketOptions } from "./dgram/state";

export class Socket {
    private readonly handle: SocketHandle;
    private readonly state: Rc<Mutex<SocketStatus>>;
    private readonly sendWake: Wake;

    constructor(handle: owned<SocketHandle>) {
        this.handle = move(handle);
        this.state = new Rc<Mutex<SocketStatus>>(new Mutex<SocketStatus>(new SocketStatus()));
        this.sendWake = new Wake();
    }

    bind(port: uint32, address: string): Task<void> {
        return this.bindTask(port, address);
    }
    bind(port: uint32): Task<void> {
        return this.bindTask(port, null);
    }
    connect(port: uint32, address: string): Task<void> {
        return this.connectTask(port, address);
    }
    connect(port: uint32): Task<void> {
        return this.connectTask(port, null);
    }
    disconnect(): void {
        const state = this.state.clone();
        let connected = false;
        {
            let guard = state.value.lock();
            connected = guard.value.connected;
        }
        if (!connected) {
            throw new Error("ERR_SOCKET_DGRAM_NOT_CONNECTED: Not connected");
        }
        disconnectNative(this.handle.socket);
        {
            let guard = state.value.lock();
            guard.value.connected = false;
        }
    }
    address(): AddressInfo {
        this.ensureOpen();
        const fields = boundFields(this.handle.socket);
        return new AddressInfo(fields.address, fields.family, fields.port);
    }
    remoteAddress(): AddressInfo | null {
        const state = this.state.clone();
        let connected = false;
        {
            let guard = state.value.lock();
            connected = guard.value.connected;
        }
        if (!connected) {
            return null;
        }
        const fields = peerFields(this.handle.socket);
        return new AddressInfo(fields.address, fields.family, fields.port);
    }
    send(message: owned<uint8[]>): Task<uint32> {
        return this.sendBytesTask(move(message), null, null);
    }
    send(message: owned<uint8[]>, port: uint32): Task<uint32> {
        return this.sendBytesTask(move(message), port, null);
    }
    send(message: owned<uint8[]>, port: uint32, address: string): Task<uint32> {
        return this.sendBytesTask(move(message), port, address);
    }
    sendText(message: string): Task<uint32> {
        return this.sendBytesTask(Buffer.from(message), null, null);
    }
    sendText(message: string, port: uint32): Task<uint32> {
        return this.sendBytesTask(Buffer.from(message), port, null);
    }
    sendText(message: string, port: uint32, address: string): Task<uint32> {
        return this.sendBytesTask(Buffer.from(message), port, address);
    }
    close(): Task<void> {
        return this.closeTask();
    }
    isClosed(): boolean {
        const state = this.state.clone();
        let closed = false;
        {
            let guard = state.value.lock();
            closed = guard.value.closed;
        }
        return closed;
    }
    setBroadcast(flag: boolean): void {
        this.ensureOpen();
        setFlagNative(this.handle.socket, flag, true);
    }
    setTTL(ttl: uint32): void {
        this.ensureOpen();
        setTTLNative(this.handle.socket, ttl, false);
    }
    setMulticastTTL(ttl: uint32): void {
        this.ensureOpen();
        setTTLNative(this.handle.socket, ttl, true);
    }
    setMulticastLoopback(flag: boolean): void {
        this.ensureOpen();
        setFlagNative(this.handle.socket, flag, false);
    }
    addMembership(multicastAddress: string, multicastInterface: string): void {
        this.ensureOpen();
        membershipNative(this.handle.socket, multicastAddress, multicastInterface, true);
    }
    addMembership(multicastAddress: string): void {
        this.ensureOpen();
        membershipNative(this.handle.socket, multicastAddress, null, true);
    }
    dropMembership(multicastAddress: string, multicastInterface: string): void {
        this.ensureOpen();
        membershipNative(this.handle.socket, multicastAddress, multicastInterface, false);
    }
    dropMembership(multicastAddress: string): void {
        this.ensureOpen();
        membershipNative(this.handle.socket, multicastAddress, null, false);
    }
    setRecvBufferSize(size: uint32): void {
        this.ensureOpen();
        setBufferSize(this.handle.socket, false, size);
    }
    getRecvBufferSize(): uint32 {
        this.ensureOpen();
        return bufferSize(this.handle.socket, false);
    }
    setSendBufferSize(size: uint32): void {
        this.ensureOpen();
        setBufferSize(this.handle.socket, true, size);
    }
    getSendBufferSize(): uint32 {
        this.ensureOpen();
        return bufferSize(this.handle.socket, true);
    }
    getSendQueueSize(): int64 {
        this.ensureOpen();
        return queueSize(this.handle.socket);
    }
    getSendQueueCount(): uint32 {
        this.ensureOpen();
        return queueCount(this.handle.socket);
    }
    ref(): void {
        reference(this.handle.socket, true);
    }
    unref(): void {
        reference(this.handle.socket, false);
    }
    onMessage(
        handler: owned<(message: owned<uint8[]>, info: owned<RemoteInfo>) => Task<void>>,
    ): origins<EventSubscription, handler> {
        return listenMessage(this.handle.socket, move(handler));
    }
    onConnect(handler: owned<() => void>): origins<EventSubscription, handler> {
        return listenConnect(this.handle.socket, move(handler));
    }
    onListening(handler: owned<() => void>): origins<EventSubscription, handler> {
        return listenListening(this.handle.socket, move(handler));
    }
    onError(handler: owned<(error: Error) => void>): origins<EventSubscription, handler> {
        return listenError(this.handle.socket, move(handler));
    }
    onClose(handler: owned<() => void>): origins<EventSubscription, handler> {
        return listenClose(this.handle.socket, move(handler));
    }
    private ensureOpen(): void {
        if (this.isClosed()) {
            throw new Error("ERR_SOCKET_DGRAM_NOT_RUNNING: Not running");
        }
    }
    private async bindTask(port: uint32, address: string | null): Task<void> {
        checkPort(port);
        this.ensureOpen();
        await bindNative(this.handle.socket, port, address);
    }
    private async connectTask(port: uint32, address: string | null): Task<void> {
        checkPort(port);
        const state = this.state.clone();
        const native = this.handle.socket.clone();
        let closed = false;
        let busy = false;
        {
            let guard = state.value.lock();
            closed = guard.value.closed;
            busy = guard.value.connected || guard.value.connecting;
            if (!closed && !busy) {
                guard.value.connecting = true;
            }
        }
        if (closed) {
            throw new Error("ERR_SOCKET_DGRAM_NOT_RUNNING: Not running");
        }
        if (busy) {
            throw new Error("ERR_SOCKET_DGRAM_IS_CONNECTED: Socket is already connected");
        }
        try {
            await connectNative(native, port, address);
            {
                let guard = state.value.lock();
                guard.value.connecting = false;
                guard.value.connected = true;
            }
        } catch (error) {
            {
                let guard = state.value.lock();
                guard.value.connecting = false;
            }
            throw move(error);
        }
    }
    private async sendBytesTask(message: owned<uint8[]>, port: uint32 | null, address: string | null): Task<uint32> {
        if (port !== null) {
            checkPort(port);
        }
        const state = this.state.clone();
        const native = this.handle.socket.clone();
        const sendWake = this.sendWake.clone();
        let closed = false;
        let connected = false;
        {
            let guard = state.value.lock();
            closed = guard.value.closed;
            connected = guard.value.connected;
            if (!closed && (port === null) === connected) {
                guard.value.pendingSends += 1;
            }
        }
        if (closed) {
            throw new Error("ERR_SOCKET_DGRAM_NOT_RUNNING: Not running");
        }
        if (port !== null && connected) {
            throw new Error("ERR_SOCKET_DGRAM_IS_CONNECTED: Socket is already connected");
        }
        if (port === null && !connected) {
            throw new Error("ERR_SOCKET_DGRAM_NOT_CONNECTED: Not connected");
        }
        try {
            return await sendNative(native, move(message), port, address);
        } finally {
            {
                let guard = state.value.lock();
                guard.value.pendingSends -= 1;
            }
            sendWake.wake();
        }
    }
    private async closeTask(): Task<void> {
        const state = this.state.clone();
        const native = this.handle.socket.clone();
        const sendWake = this.sendWake.clone();
        let already = false;
        {
            let guard = state.value.lock();
            if (guard.value.closed) {
                already = true;
            } else {
                guard.value.closed = true;
                guard.value.connected = false;
            }
        }
        if (already) {
            throw new Error("ERR_SOCKET_DGRAM_NOT_RUNNING: Not running");
        }
        while (true) {
            let pending: uint32 = 0;
            {
                let guard = state.value.lock();
                pending = guard.value.pendingSends;
            }
            if (pending === 0) {
                break;
            }
            await sendWake.wait();
        }
        await closeSocket(native);
    }
}

function createSocketFromOptions(options: SocketOptions): Socket {
    const family = options.family;
    if (family !== "udp4" && family !== "udp6") {
        throw new Error("ERR_INVALID_ARG_VALUE: The family must be udp4 or udp6");
    }
    const native = createSocketNative(
        family,
        options.reuseAddr,
        options.ipv6Only,
        options.recvBufferSize,
        options.sendBufferSize,
    );
    return new Socket(new SocketHandle(move(native)));
}

export function createSocket(
    options: SocketOptions,
    messageListener: owned<(message: owned<uint8[]>, info: owned<RemoteInfo>) => Task<void>>,
): Socket {
    const socket = createSocketFromOptions(options);
    socket.onMessage(move(messageListener));
    return move(socket);
}
export function createSocket(options: SocketOptions): Socket {
    return createSocketFromOptions(options);
}
export function createSocket(
    family: string,
    messageListener: owned<(message: owned<uint8[]>, info: owned<RemoteInfo>) => Task<void>>,
): Socket {
    return createSocket(new SocketOptions(family), move(messageListener));
}
export function createSocket(family: string): Socket {
    return createSocket(new SocketOptions(family));
}
