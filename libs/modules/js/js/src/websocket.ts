import { Atomic } from "common:atomic";
import { Mutex } from "common:mutex";
import { replace } from "common:ownership";
import { Rc, Weak } from "common:rc";
import { byteCount } from "common:text";
import { int32From, int64From, uint8From } from "common:numbers/exact";
import {
    nativeWebSocketBufferedAmount as jsNativeWebSocketBufferedAmount,
    nativeWebSocketCreate,
    nativeWebSocketOnClose as jsNativeWebSocketOnClose,
    nativeWebSocketOnError,
    nativeWebSocketOnMessage,
    nativeWebSocketOnOpen,
    nativeWebSocketRemove,
    nativeWebSocketSendBytes,
    nativeWebSocketSendText,
} from "./websocket/host.js";
// Owns WebSocket and its typed connection snapshots over the platform global.
import { reportError } from "./subscriptions/report";
import { EventSubscription, SubscriptionHandle, closedSubscriptionHandle } from "./subscriptions/handle";
import type { NativeWebSocket, NativeWebSocketListener } from "./websocket/handles";

function nativeWebSocketReadyState(socket: NativeWebSocket): uint8 {
    return uint8From(socket.readyState());
}
function nativeWebSocketBufferedAmount(socket: NativeWebSocket): int64 {
    return int64From(jsNativeWebSocketBufferedAmount(socket));
}

function nativeWebSocketCloseWithCode(socket: NativeWebSocket, code: int32, reason: string): void {
    socket.close(float64(code), reason);
}

function nativeWebSocketOnClose(
    socket: NativeWebSocket,
    listener: owned<(code: int32, reason: string, wasClean: boolean) => void>,
): NativeWebSocketListener {
    const stored = move(listener);
    return jsNativeWebSocketOnClose(
        socket,
        move((code, reason, wasClean) => stored(int32From(code), reason, wasClean)),
    );
}

export class WebSocketMessage {
    readonly data: string | uint8[];

    constructor(data: string) {
        this.data = data;
    }

    constructor(data: Slice<uint8>) {
        this.data = [...data];
    }
}

export class WebSocketCloseEvent {
    readonly code: int32;
    readonly reason: string;
    readonly wasClean: boolean;

    constructor(code: int32, reason: string, wasClean: boolean) {
        this.code = code;
        this.reason = reason;
        this.wasClean = wasClean;
    }
}

class SubscriptionEntry {
    readonly id: uint32;
    readonly handle: SubscriptionHandle;

    constructor(id: uint32, handle: SubscriptionHandle) {
        this.id = id;
        this.handle = handle.clone();
    }
}

class SubscriptionState {
    nextId: uint32;
    entries: SubscriptionEntry[];

    constructor() {
        let entries: SubscriptionEntry[] = [];
        this.nextId = 1;
        this.entries = move(entries);
    }
}

function createSubscriptionState(): Rc<Mutex<SubscriptionState>> {
    return new Rc<Mutex<SubscriptionState>>(new Mutex<SubscriptionState>(new SubscriptionState()));
}

function allocateId(state: Rc<Mutex<SubscriptionState>>): uint32 {
    let id: uint32 = 0;
    {
        let guard = state.value.lock();
        id = guard.value.nextId;
        guard.value.nextId = guard.value.nextId + 1;
    }
    return id;
}

function addEntry(state: Rc<Mutex<SubscriptionState>>, id: uint32, handle: SubscriptionHandle): void {
    const entry = new SubscriptionEntry(id, handle);
    {
        let guard = state.value.lock();
        guard.value.entries.push(move(entry));
    }
}

function detachEntry(weak: Weak<Mutex<SubscriptionState>>, id: uint32): void {
    const state = weak.upgrade();
    if (state === null) {
        return;
    }
    {
        let guard = state.value.lock();
        let i: uint32 = 0;
        while (i < guard.value.entries.len()) {
            if (guard.value.entries[i].id === id) {
                guard.value.entries.remove(i);
                break;
            }
            i += 1;
        }
    }
}

function closeSubscriptions(state: Rc<Mutex<SubscriptionState>>): void {
    let entries: SubscriptionEntry[] = [];
    {
        let guard = state.value.lock();
        let empty: SubscriptionEntry[] = [];
        entries = replace(guard.value.entries, move(empty));
    }
    for (const entry of entries) {
        entry.handle.close();
    }
}

function finishSubscription(state: Rc<Mutex<SubscriptionState>>, token: NativeWebSocketListener): EventSubscription {
    const id = allocateId(state);
    const entryId = id;
    const weakState = state.downgrade();
    const handle = new SubscriptionHandle(
        move((): void => {
            detachEntry(weakState, entryId);
            nativeWebSocketRemove(token);
        }),
    );
    addEntry(state, id, handle);
    return new EventSubscription(handle);
}

function attachCloseCleanup(socket: NativeWebSocket, state: Rc<Mutex<SubscriptionState>>): NativeWebSocketListener {
    const currentState = state.clone();
    return nativeWebSocketOnClose(
        socket,
        move((code: int32, reason: string, wasClean: boolean): void => {
            closeSubscriptions(currentState);
        }),
    );
}

export class WebSocket {
    static readonly CONNECTING: uint8 = 0;
    static readonly OPEN: uint8 = 1;
    static readonly CLOSING: uint8 = 2;
    static readonly CLOSED: uint8 = 3;
    readonly url: string;
    private readonly handle: NativeWebSocket;
    private readonly state: Rc<Mutex<SubscriptionState>>;

    constructor(url: string) {
        let protocols: string[] = [];
        const handle = nativeWebSocketCreate(url, protocols);
        this.handle = handle;
        this.url = handle.url();
        this.state = createSubscriptionState();
        attachCloseCleanup(handle, this.state);
    }

    constructor(url: string, protocols: Slice<string>) {
        let copied: string[] = [];
        for (const protocol of protocols) {
            copied.push(protocol);
        }
        const handle = nativeWebSocketCreate(url, copied);
        this.handle = handle;
        this.url = handle.url();
        this.state = createSubscriptionState();
        attachCloseCleanup(handle, this.state);
    }

    protocol(): string {
        return this.handle.protocol();
    }

    extensions(): string {
        return this.handle.extensions();
    }

    readyState(): uint8 {
        return nativeWebSocketReadyState(this.handle);
    }

    bufferedAmount(): int64 {
        return nativeWebSocketBufferedAmount(this.handle);
    }

    send(data: string): void {
        if (this.readyState() === WebSocket.CONNECTING) {
            throw new Error("ERR_INVALID_STATE: WebSocket is not open");
        }
        nativeWebSocketSendText(this.handle, data);
    }

    send(data: Slice<uint8>): void {
        if (this.readyState() === WebSocket.CONNECTING) {
            throw new Error("ERR_INVALID_STATE: WebSocket is not open");
        }
        nativeWebSocketSendBytes(this.handle, data);
    }

    close(): void {
        const state = this.readyState();
        if (state === WebSocket.CLOSING || state === WebSocket.CLOSED) {
            return;
        }
        this.handle.close();
    }

    close(code: int32, reason: string): void {
        const state = this.readyState();
        if (state === WebSocket.CLOSING || state === WebSocket.CLOSED) {
            return;
        }
        if (code !== 1000 && (code < 3000 || code > 4999)) {
            throw new Error("ERR_INVALID_ARG_VALUE: Invalid WebSocket close code");
        }
        if (reason.byteCount() > 123) {
            throw new Error("ERR_INVALID_ARG_VALUE: WebSocket close reason is too long");
        }
        nativeWebSocketCloseWithCode(this.handle, code, reason);
    }

    onOpen(listener: owned<() => void>): EventSubscription {
        if (this.readyState() === WebSocket.CLOSED) {
            return new EventSubscription(closedSubscriptionHandle());
        }
        const callback = move(listener);
        const token = nativeWebSocketOnOpen(
            this.handle,
            move((): void => {
                try {
                    callback();
                } catch (error) {
                    reportError(move(error));
                }
            }),
        );
        return finishSubscription(this.state, token);
    }

    onMessage(listener: owned<(message: WebSocketMessage) => void>): EventSubscription {
        if (this.readyState() === WebSocket.CLOSED) {
            return new EventSubscription(closedSubscriptionHandle());
        }
        const callback = move(listener);
        const token = nativeWebSocketOnMessage(
            this.handle,
            move((isText: boolean, text: string, bytes: uint8[]): void => {
                try {
                    if (isText) {
                        callback(new WebSocketMessage(text));
                    } else {
                        callback(new WebSocketMessage(bytes));
                    }
                } catch (error) {
                    reportError(move(error));
                }
            }),
        );
        return finishSubscription(this.state, token);
    }

    onError(listener: owned<(error: Error) => void>): EventSubscription {
        if (this.readyState() === WebSocket.CLOSED) {
            return new EventSubscription(closedSubscriptionHandle());
        }
        const callback = move(listener);
        const token = nativeWebSocketOnError(
            this.handle,
            move((message: string): void => {
                try {
                    callback(new Error(message));
                } catch (error) {
                    reportError(move(error));
                }
            }),
        );
        return finishSubscription(this.state, token);
    }

    onClose(listener: owned<(event: WebSocketCloseEvent) => void>): EventSubscription {
        if (this.readyState() === WebSocket.CLOSED) {
            return new EventSubscription(closedSubscriptionHandle());
        }
        const callback = move(listener);
        const closed = new Rc<Atomic<boolean>>(new Atomic<boolean>(false));
        const finished = closed.clone();
        const token = nativeWebSocketOnClose(
            this.handle,
            move((code: int32, reason: string, wasClean: boolean): void => {
                finished.value.store(true);
                const event = new WebSocketCloseEvent(code, reason, wasClean);
                try {
                    callback(event);
                } catch (error) {
                    reportError(move(error));
                }
            }),
        );
        const handle = new SubscriptionHandle(
            move((): void => {
                nativeWebSocketRemove(token);
            }),
            closed,
        );
        return new EventSubscription(handle);
    }
}
