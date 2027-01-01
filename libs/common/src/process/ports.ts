import { Mutex } from "../mutex";
import { replace } from "../ownership";
import { Rc } from "../rc";
import { Clone } from "lang:capabilities";

import { type Endpoint, waitReady } from "platform:io";
import { close, ready } from "../executor/broker";
import { channelPair } from "platform:worker_threads/native";
import { Delivery, Envelope, Wire, encode, payloadCopy } from "./frames";
import { inheritChannel, NativePlan } from "./launch";
import { background } from "../tasks";

type Stop = () => void;

class State {
    wire: Wire | null;
    current: Delivery | null;
    received: MessagePortHandle | null;
    started: boolean;
    reader: Stop | null;
    writer: Stop | null;

    constructor(wire: owned<Wire>) {
        this.wire = move(wire);
        this.current = null;
        this.received = null;
        this.started = false;
        this.reader = null;
        this.writer = null;
    }

    receive(this: mut<State>): int32 {
        if (this.wire === null) {
            return -1;
        }
        if (this.current !== null) {
            return 0;
        }
        const status = this.wire.receive();
        if (status !== 1) {
            return status;
        }
        this.current = new Delivery(this.wire.input);
        this.wire.input = new Envelope();
        return 1;
    }
}

export class MessagePortHandle implements Clone {
    readonly key: int64;
    readonly state: Rc<Mutex<State>>;

    constructor(key: int64, wire: owned<Wire>) {
        this.key = key;
        this.state = new Rc<Mutex<State>>(new Mutex<State>(new State(move(wire))));
    }
}

export type PortPair = { port1: MessagePortHandle; port2: MessagePortHandle };

export function pair(left: int64, right: int64): PortPair {
    const endpoints = channelPair();
    return {
        port1: new MessagePortHandle(left, new Wire(endpoints[0])),
        port2: new MessagePortHandle(right, new Wire(endpoints[1])),
    };
}

function closed(): never {
    throw new Error("ERR_CLOSED_MESSAGE_PORT: Message port is closed");
}

function endpoint(handle: MessagePortHandle): Endpoint {
    let guard = handle.state.value.lock();
    const wire: borrow<Wire | null> = guard.value.wire;
    if (wire === null) {
        closed();
    }
    return wire.port;
}

export function inherited(plan: mut<NativePlan>, handle: MessagePortHandle): void {
    inheritChannel(plan, endpoint(handle));
}

export function keyOf(handle: MessagePortHandle): int64 {
    return handle.key;
}

export function portIsClosed(handle: MessagePortHandle): boolean {
    let guard = handle.state.value.lock();
    return guard.value.wire === null;
}

export function started(handle: MessagePortHandle): boolean {
    let guard = handle.state.value.lock();
    return guard.value.started && guard.value.wire !== null;
}

export function beginReading(handle: MessagePortHandle): boolean {
    let guard = handle.state.value.lock();
    if (guard.value.wire === null || guard.value.started) {
        return false;
    }
    guard.value.started = true;
    return true;
}

export function follow(handle: MessagePortHandle, writing: boolean, task: owned<Task<void>>): void {
    const stop = background(move(task));
    let guard = handle.state.value.lock();
    if (guard.value.wire === null) {
        return;
    }
    if (writing) {
        guard.value.writer = move(stop);
    } else {
        guard.value.reader = move(stop);
    }
}

export function finishPort(handle: MessagePortHandle): void {
    let retired: Wire | null = null;
    {
        let guard = handle.state.value.lock();
        retired = replace(guard.value.wire, null);
        guard.value.reader = null;
        guard.value.writer = null;
    }
    if (retired !== null) {
        close(retired.port);
    }
}

export function receive(handle: MessagePortHandle): int32 {
    let guard = handle.state.value.lock();
    return guard.value.receive();
}

export function readReady(handle: MessagePortHandle): Task<void> {
    return ready(endpoint(handle), false);
}

export function writeReady(handle: MessagePortHandle): Task<void> {
    return ready(endpoint(handle), true);
}

export function nextFrame(handle: MessagePortHandle): void {
    let guard = handle.state.value.lock();
    guard.value.current = null;
    guard.value.received = null;
}

export function message(handle: MessagePortHandle): string | uint8[] | null {
    let guard = handle.state.value.lock();
    const current: borrow<Delivery | null> = guard.value.current;
    if (current === null) {
        closed();
    }
    return payloadCopy(current.data);
}

export function readPort(handle: MessagePortHandle, key: int64): MessagePortHandle | null {
    let guard = handle.state.value.lock();
    let state: mut<State> = guard.value;
    if (state.current === null) {
        closed();
    }
    const incoming = replace(state.current.transfer, null);
    if (incoming !== null) {
        state.received = new MessagePortHandle(key, move(incoming));
    }
    return state.received.clone();
}

export function initial(handle: MessagePortHandle): string | uint8[] | null {
    while (true) {
        const status = receive(handle);
        if (status < 0) {
            throw new Error("ERR_WORKER_NOT_RUNNING: Worker data is missing");
        }
        if (status === 1) {
            try {
                let guard = handle.state.value.lock();
                const current: borrow<Delivery | null> = guard.value.current;
                if (current === null || current.transfer !== null) {
                    throw new Error("ERR_INVALID_ARG_VALUE: Invalid worker greeting");
                }
                return payloadCopy(current.data);
            } finally {
                nextFrame(handle);
            }
        }
        waitReady([endpoint(handle)], [false], -1);
    }
}

function queue(handle: MessagePortHandle, packet: owned<Envelope>): boolean {
    let guard = handle.state.value.lock();
    let wire: mut<Wire | null> = guard.value.wire;
    if (wire === null) {
        closed();
    }
    return wire.enqueue(move(packet));
}

export function post(
    handle: MessagePortHandle,
    tag: uint8,
    bytes: Slice<uint8>,
    transfer: MessagePortHandle | null,
): boolean {
    if (transfer === null) {
        return queue(handle, encode(tag, bytes, null));
    }
    if (transfer.key === handle.key) {
        throw new Error("ERR_INVALID_TRANSFER_OBJECT: Cannot transfer to itself");
    }
    let reader: Stop | null = null;
    let writer: Stop | null = null;
    let start = false;
    {
        let guard = transfer.state.value.lock();
        if (guard.value.wire === null) {
            closed();
        }
        const packet = encode(tag, bytes, guard.value.wire);
        start = queue(handle, move(packet));
        if (guard.value.current === null) {
            reader = replace(guard.value.reader, null);
        }
        writer = replace(guard.value.writer, null);
        guard.value.wire = null;
    }
    try {
        if (reader !== null) {
            reader();
        }
    } finally {
        if (writer !== null) {
            writer();
        }
    }
    return start;
}

export function resumeWriting(handle: MessagePortHandle): boolean {
    let guard = handle.state.value.lock();
    const state: borrow<State> = guard.value;
    if (state.writer !== null || state.wire === null) {
        return false;
    }
    return state.wire.head < state.wire.output.len();
}

export function flush(handle: MessagePortHandle): boolean {
    let guard = handle.state.value.lock();
    let state: mut<State> = guard.value;
    if (state.wire === null) {
        return true;
    }
    if (!state.wire.flush()) {
        return false;
    }
    state.writer = null;
    return true;
}
