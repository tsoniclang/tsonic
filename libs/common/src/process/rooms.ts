import { Mutex } from "../mutex";
import { executor, slot } from "../threads";
import { Clone } from "lang:capabilities";

import { Wire, payloadCopy } from "./frames";
import { takeWorkerChannel } from "./greeting";
import { initial, MessagePortHandle, pair, started, finishPort } from "./ports";
import { eventOwner } from "../events/program";

class Parent {
    readonly port: MessagePortHandle | null;
    readonly payload: string | uint8[] | null;

    constructor() {
        const channel = takeWorkerChannel();
        if (channel === null) {
            this.port = null;
            this.payload = null;
        } else {
            const port = new MessagePortHandle(eventOwner().privateKey(), new Wire(channel));
            this.payload = initial(port);
            this.port = move(port);
        }
    }
}

function createParent(): Parent {
    return new Parent();
}

export function parentHandle(): MessagePortHandle | null {
    return slot<Parent>(executor, createParent).value.port.clone();
}

export function workerData(): string | uint8[] | null {
    return payloadCopy(slot<Parent>(executor, createParent).value.payload);
}

export class BroadcastChannelHandle implements Clone {
    readonly name: string;
    readonly reader: MessagePortHandle;
    readonly writer: MessagePortHandle;

    constructor(name: string, left: int64, right: int64) {
        const { port1, port2 } = pair(left, right);
        this.name = name;
        this.reader = move(port1);
        this.writer = move(port2);
    }
}

class Rooms {
    readonly entries: Mutex<BroadcastChannelHandle[]>;

    constructor() {
        this.entries = new Mutex<BroadcastChannelHandle[]>([]);
    }
}

function createRooms(): Rooms {
    return new Rooms();
}

export function joinRoom(name: string, left: int64, right: int64): BroadcastChannelHandle {
    const channel = new BroadcastChannelHandle(name, left, right);
    const rooms = slot<Rooms>(executor, createRooms);
    let guard = rooms.value.entries.lock();
    guard.value.push(channel.clone());
    return move(channel);
}

export function channelName(handle: BroadcastChannelHandle): string {
    return handle.name;
}

export function roomReader(handle: BroadcastChannelHandle): MessagePortHandle {
    return handle.reader.clone();
}

export function targets(handle: BroadcastChannelHandle): MessagePortHandle[] {
    const rooms = slot<Rooms>(executor, createRooms);
    let guard = rooms.value.entries.lock();
    let result: MessagePortHandle[] = [];
    for (const item of guard.value) {
        if (item.reader.key === handle.reader.key || item.name !== handle.name) {
            continue;
        }
        if (started(item.reader)) {
            result.push(item.writer.clone());
        }
    }
    return move(result);
}

export function leaveRoom(handle: BroadcastChannelHandle): void {
    const rooms = slot<Rooms>(executor, createRooms);
    {
        let guard = rooms.value.entries.lock();
        for (let i: uint32 = 0; i < guard.value.len(); i += 1) {
            if (guard.value[i].reader.key === handle.reader.key) {
                guard.value.remove(i);
                break;
            }
        }
    }
    finishPort(handle.writer);
}
