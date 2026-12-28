import { privateKey, privateListener, dispatchPrivate, endPrivate, removal } from "../events/registry";
import { dispatch, watchSource } from "../events/transport";
import { setImmediate } from "../timers/promises";
import { workerIdentity, takeWorkerChannel } from "../system/context";
import {
    MessagePortHandle, BroadcastChannelHandle, PortPair, parentHandle, dataKind, dataText, dataBytes,
    pair, partner, keyOf, portIsClosed, beginReading, finishPort, receive, readReady, nextFrame,
    byteMessage, readText, readBytes, readPort, resumeWriting, postBytes, postText, postEmpty, writeReady, flush,
    joinRoom, roomReader, roomCount, roomTarget, leaveRoom
} from "./native";

export function mainThread(): boolean { return workerIdentity() === 0; }
export function currentThreadId(): int32 { return workerIdentity(); }

export function parentPortHandle(): MessagePortHandle | null {
    const descriptor = takeWorkerChannel();
    return parentHandle(descriptor, descriptor >= 0 ? privateKey() : 0);
}

export function workerDataPayload(): string | uint8[] | null {
    parentPortHandle();
    const kind = dataKind();
    if (kind === 1) return dataText();
    if (kind === 2) return dataBytes();
    return null;
}

export function createMessageChannel(): PortPair {
    workerIdentity();
    const port1 = pair(privateKey(), privateKey());
    return { port1, port2: partner(port1) };
}

export function portClose(handle: MessagePortHandle): void {
    if (portIsClosed(handle)) return;
    finishPort(handle);
    const key = keyOf(handle);
    try { dispatchPrivate(key, 2); }
    finally { endPrivate(key); }
}

function portFailure(handle: MessagePortHandle, error: Error): void {
    if (portIsClosed(handle)) return;
    try { dispatchPrivate(keyOf(handle), 3); }
    finally { portClose(handle); }
}

function drain(handle: MessagePortHandle): void {
    while (!portIsClosed(handle)) {
        const result = receive(handle);
        if (result === 0) return;
        if (result < 0) {
            portClose(handle);
            return;
        }
        try { dispatchPrivate(keyOf(handle), 1); }
        finally { nextFrame(handle); }
    }
}

export function endReader(handle: MessagePortHandle): void {
    try { drain(handle); }
    catch (error) { portFailure(handle, error); }
    finally { portClose(handle); }
}

async function readMessages(handle: MessagePortHandle): Task<void> {
    await setImmediate();
    while (!portIsClosed(handle)) {
        drain(handle);
        if (!portIsClosed(handle)) await readReady(handle);
    }
}

export function portStart(handle: MessagePortHandle): void {
    if (!beginReading(handle)) return;
    watchSource(dispatch(readMessages(handle), move((error: Error): void => { portFailure(handle, error); })));
}

async function writeMessages(handle: MessagePortHandle): Task<void> {
    do {
        await writeReady(handle);
    } while (!flush(handle));
}

function sending(handle: MessagePortHandle, started: boolean): void {
    if (!started) return;
    dispatch(writeMessages(handle), move((error: Error): void => { portFailure(handle, error); }));
}

export function sendInitial(handle: MessagePortHandle, data: string | uint8[] | null): void {
    if (data === null) sending(handle, postEmpty(handle));
    else portPostMessage(handle, data, null);
}

export function portPostMessage(
    handle: MessagePortHandle, data: string | uint8[], transferPort: MessagePortHandle | null
): void {
    const started = is<string>(data)
        ? postText(handle, data, transferPort)
        : postBytes(handle, data, transferPort);
    if (transferPort !== null) endPrivate(keyOf(transferPort));
    sending(handle, started);
}

function payload(handle: MessagePortHandle): string | uint8[] {
    if (byteMessage(handle)) return readBytes(handle);
    return readText(handle);
}

export function onPortMessage(
    handle: MessagePortHandle,
    listener: owned<(message: owned<string | uint8[]>, ports: MessagePortHandle[]) => void>
): origins<() => void, listener> {
    if (portIsClosed(handle)) return (): void => {};
    const ticket = privateListener(keyOf(handle), move((kind: int32): void => {
        if (kind !== 1) return;
        let ports: MessagePortHandle[] = [];
        const port = readPort(handle, privateKey());
        if (port !== null) {
            sending(port, resumeWriting(port));
            ports.add(port);
        }
        listener(payload(handle), ports);
    }));
    portStart(handle);
    return removal(ticket);
}

export function onPortMessageError(
    handle: MessagePortHandle, listener: owned<(error: Error) => void>
): origins<() => void, listener> {
    if (portIsClosed(handle)) return (): void => {};
    return removal(privateListener(keyOf(handle), move((kind: int32): void => {
        if (kind === 3) listener(new Error("ERR_MESSAGE_PORT_CLOSED: Message could not be delivered"));
    })));
}

export function onPortClose(handle: MessagePortHandle, listener: owned<() => void>): origins<() => void, listener> {
    if (portIsClosed(handle)) return (): void => {};
    const ticket = privateListener(keyOf(handle), move((kind: int32): void => {
        if (kind === 2) listener();
    }));
    portStart(handle);
    return removal(ticket);
}

export function createBroadcastChannel(name: string): BroadcastChannelHandle {
    workerIdentity();
    return joinRoom(name, privateKey(), privateKey());
}

export function channelPost(handle: BroadcastChannelHandle, data: string | uint8[]): void {
    if (channelIsClosed(handle)) throw new Error("ERR_CLOSED_MESSAGE_PORT: Message port is closed");
    const count = roomCount();
    for (let i: uint32 = 0; i < count; i += 1) {
        const other = roomTarget(handle, i);
        if (other !== null) portPostMessage(other, data, null);
    }
}

export function channelClose(handle: BroadcastChannelHandle): void {
    if (channelIsClosed(handle)) return;
    leaveRoom(handle);
    portClose(roomReader(handle));
}

export function channelIsClosed(handle: BroadcastChannelHandle): boolean { return portIsClosed(roomReader(handle)); }

export function onChannelMessage(
    handle: BroadcastChannelHandle, listener: owned<(message: owned<string | uint8[]>) => void>
): origins<() => void, listener> {
    if (channelIsClosed(handle)) return (): void => {};
    const port = roomReader(handle);
    const ticket = privateListener(keyOf(port), move((kind: int32): void => {
        if (kind === 1) listener(payload(port));
    }));
    portStart(port);
    return removal(ticket);
}

export function onChannelMessageError(
    handle: BroadcastChannelHandle, listener: owned<(error: Error) => void>
): origins<() => void, listener> {
    return onPortMessageError(roomReader(handle), move(listener));
}
