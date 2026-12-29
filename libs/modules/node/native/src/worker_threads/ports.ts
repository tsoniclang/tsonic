import { toBytes } from "common:text";
import { privateKey, privateListener, dispatchPrivate, endPrivate, removal } from "../events/registry";
import { dispatch } from "../events/transport";
import { setImmediate } from "../timers/promises";
import { workerIdentity } from "../system/context";
import {
    MessagePortHandle,
    BroadcastChannelHandle,
    PortPair,
    parentHandle,
    workerData,
    follow,
    pair,
    keyOf,
    portIsClosed,
    beginReading,
    finishPort,
    receive,
    readReady,
    nextFrame,
    message,
    readPort,
    resumeWriting,
    post,
    writeReady,
    flush,
    joinRoom,
    roomReader,
    targets,
    leaveRoom,
} from "./native";

export function mainThread(): boolean {
    return workerIdentity() === 0;
}
export function currentThreadId(): int32 {
    return workerIdentity();
}

export function parentPortHandle(): MessagePortHandle | null {
    return parentHandle();
}
export function workerDataPayload(): string | uint8[] | null {
    return workerData();
}

export function createMessageChannel(): PortPair {
    workerIdentity();
    return pair(privateKey(), privateKey());
}

export function portClose(handle: MessagePortHandle): void {
    if (portIsClosed(handle)) {
        return;
    }
    finishPort(handle);
    const key = keyOf(handle);
    try {
        dispatchPrivate(key, 2);
    } finally {
        endPrivate(key);
    }
}

function portFailure(handle: MessagePortHandle, error: Error): void {
    if (portIsClosed(handle)) {
        return;
    }
    try {
        dispatchPrivate(keyOf(handle), 3);
    } finally {
        portClose(handle);
    }
}

function drain(handle: MessagePortHandle): void {
    while (!portIsClosed(handle)) {
        const result = receive(handle);
        if (result === 0) {
            return;
        }
        if (result < 0) {
            portClose(handle);
            return;
        }
        try {
            dispatchPrivate(keyOf(handle), 1);
        } finally {
            nextFrame(handle);
        }
    }
}

export function endReader(handle: MessagePortHandle): void {
    try {
        drain(handle);
    } catch (error) {
        portFailure(handle, error);
    } finally {
        portClose(handle);
    }
}

async function readMessages(handle: owned<MessagePortHandle>): Task<void> {
    await setImmediate();
    while (!portIsClosed(handle)) {
        drain(handle);
        if (!portIsClosed(handle)) {
            await readReady(handle);
        }
    }
}

export function portStart(handle: MessagePortHandle): void {
    if (!beginReading(handle)) {
        return;
    }
    const target = handle.clone();
    const work = dispatch(
        readMessages(handle.clone()),
        move((error: Error): void => {
            portFailure(target, error);
        }),
    );
    follow(handle, false, move(work));
}

async function writeMessages(handle: owned<MessagePortHandle>): Task<void> {
    do {
        await writeReady(handle);
    } while (!flush(handle));
}

function sending(handle: MessagePortHandle, started: boolean): void {
    if (!started) {
        return;
    }
    const target = handle.clone();
    const work = dispatch(
        writeMessages(handle.clone()),
        move((error: Error): void => {
            portFailure(target, error);
        }),
    );
    follow(handle, true, move(work));
}

export function sendInitial(handle: MessagePortHandle, data: string | uint8[] | null): void {
    if (data === null) {
        sending(handle, post(handle, 0, [], null));
    } else {
        portPostMessage(handle, data, null);
    }
}

export function portPostMessage(
    handle: MessagePortHandle,
    data: string | uint8[],
    transferPort: MessagePortHandle | null,
): void {
    const started = is<string>(data)
        ? post(handle, 1, data.toBytes(), transferPort)
        : post(handle, 2, data, transferPort);
    if (transferPort !== null) {
        endPrivate(keyOf(transferPort));
    }
    sending(handle, started);
}

function payload(handle: MessagePortHandle): string | uint8[] {
    const value = message(handle);
    if (value === null) {
        throw new Error("ERR_INVALID_ARG_VALUE: Missing worker message");
    }
    return move(value);
}

export function onPortMessage(
    handle: MessagePortHandle,
    listener: owned<(message: owned<string | uint8[]>, ports: MessagePortHandle[]) => void>,
): origins<() => void, listener> {
    if (portIsClosed(handle)) {
        return (): void => {};
    }
    const target = handle.clone();
    const ticket = privateListener(
        keyOf(handle),
        move((kind: int32): void => {
            if (kind !== 1) {
                return;
            }
            let ports: MessagePortHandle[] = [];
            const port = readPort(target, privateKey());
            if (port !== null) {
                sending(port, resumeWriting(port));
                ports.push(move(port));
            }
            listener(payload(target), ports);
        }),
    );
    portStart(handle);
    return removal(move(ticket));
}

export function onPortMessageError(
    handle: MessagePortHandle,
    listener: owned<(error: Error) => void>,
): origins<() => void, listener> {
    if (portIsClosed(handle)) {
        return (): void => {};
    }
    return removal(
        privateListener(
            keyOf(handle),
            move((kind: int32): void => {
                if (kind === 3) {
                    listener(new Error("ERR_MESSAGE_PORT_CLOSED: Message could not be delivered"));
                }
            }),
        ),
    );
}

export function onPortClose(handle: MessagePortHandle, listener: owned<() => void>): origins<() => void, listener> {
    if (portIsClosed(handle)) {
        return (): void => {};
    }
    const ticket = privateListener(
        keyOf(handle),
        move((kind: int32): void => {
            if (kind === 2) {
                listener();
            }
        }),
    );
    portStart(handle);
    return removal(move(ticket));
}

export function createBroadcastChannel(name: string): BroadcastChannelHandle {
    workerIdentity();
    return joinRoom(name, privateKey(), privateKey());
}

export function channelPost(handle: BroadcastChannelHandle, data: string | uint8[]): void {
    if (channelIsClosed(handle)) {
        throw new Error("ERR_CLOSED_MESSAGE_PORT: Message port is closed");
    }
    for (const other of targets(handle)) {
        portPostMessage(other, data, null);
    }
}

export function channelClose(handle: BroadcastChannelHandle): void {
    if (channelIsClosed(handle)) {
        return;
    }
    leaveRoom(handle);
    portClose(roomReader(handle));
}

export function channelIsClosed(handle: BroadcastChannelHandle): boolean {
    return portIsClosed(roomReader(handle));
}

export function onChannelMessage(
    handle: BroadcastChannelHandle,
    listener: owned<(message: owned<string | uint8[]>) => void>,
): origins<() => void, listener> {
    if (channelIsClosed(handle)) {
        return (): void => {};
    }
    const port = roomReader(handle);
    const target = port.clone();
    const ticket = privateListener(
        keyOf(port),
        move((kind: int32): void => {
            if (kind === 1) {
                listener(payload(target));
            }
        }),
    );
    portStart(port);
    return removal(move(ticket));
}

export function onChannelMessageError(
    handle: BroadcastChannelHandle,
    listener: owned<(error: Error) => void>,
): origins<() => void, listener> {
    return onPortMessageError(roomReader(handle), move(listener));
}
