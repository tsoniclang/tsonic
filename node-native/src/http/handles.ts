import { Copyable } from "lang:capabilities";
import { Mutex, Atomic } from "lang:threads";
import { Listeners, emitError } from "../events/transport";
import { Connection } from "common:network/connection";
import { Decoder } from "common:network/framing";
import { Header, Head } from "common:network/headers";
import { Turns } from "common:network/turns";
import { Waiters } from "../streams/wait";
import { StringDecoder } from "../string_decoder";
import { Headers } from "./headers";
import { Manager } from "common:network/agent";
import { Lease } from "./agent";
import { Deadline } from "./deadline";

export class AgentSlot {
    value: Shared<Manager>;
    constructor(value: owned<Shared<Manager>>) { this.value = move(value); }
}

// Allocate a subscription list only on registration. A delivery never holds the slot lock.
class Slot<F> {
    private readonly slot: Mutex<Listeners<F> | null>;

    constructor() { this.slot = new Mutex<Listeners<F> | null>(null); }

    current(): Listeners<F> | null {
        using guard = this.slot.lock();
        return copy(guard.value);
    }

    active(): Listeners<F> {
        using guard = this.slot.lock();
        if (guard.value !== null) return copy(guard.value);
        const list = new Listeners<F>();
        guard.value = copy(list);
        return move(list);
    }
}

export function fire(slot: Slot<() => void>): void {
    const list = slot.current();
    if (list !== null) notify(list);
}

export function report(slot: Slot<(error: Error) => void>, error: Error): void {
    const list = slot.current();
    if (list !== null) emitError(list, error);
}

export function notify(list: Listeners<() => void>): void {
    for (const entry of list.snapshot()) {
        if (entry.value.id.load() !== 0) entry.value.handler();
    }
}

export function headersOf(fields: Header[]): Headers {
    let result = new Headers();
    for (const entry of fields) result.append(entry.name, entry.value);
    return move(result);
}

export function premature(): Error {
    return new Error("ERR_STREAM_PREMATURE_CLOSE: Premature close");
}

export class Exchange {
    readonly lease: Shared<Lease> | null;
    readonly connected: Mutex<Connection | null>;
    readonly closed: Atomic<boolean>;
    readonly ended: Atomic<boolean>;
    readonly committed: Atomic<boolean>;
    readonly expired: Shared<Atomic<boolean>>;
    readonly received: Atomic<boolean>;
    readonly persistent: Atomic<boolean>;
    readonly changed: Waiters;
    readonly failure: Mutex<string | null>;
    readonly errors: Slot<(error: Error) => void>;
    readonly finish: Slot<() => void>;
    readonly close: Slot<() => void>;
    readonly timeout: Slot<() => void>;
    readonly idle: Deadline;
    readonly request: Deadline;

    constructor(lease: owned<Shared<Lease> | null>, connection: owned<Connection | null>) {
        this.lease = move(lease);
        this.connected = new Mutex<Connection | null>(move(connection));
        this.closed = new Atomic<boolean>(false);
        this.ended = new Atomic<boolean>(false);
        this.committed = new Atomic<boolean>(false);
        this.expired = new Shared<Atomic<boolean>>(new Atomic<boolean>(false));
        this.received = new Atomic<boolean>(false);
        this.persistent = new Atomic<boolean>(true);
        this.changed = new Waiters();
        this.failure = new Mutex<string | null>(null);
        this.errors = new Slot<(error: Error) => void>();
        this.finish = new Slot<() => void>();
        this.close = new Slot<() => void>();
        this.timeout = new Slot<() => void>();
        this.idle = new Deadline();
        this.request = new Deadline();
    }

    wire(): Connection | null {
        using guard = this.connected.lock();
        return copy(guard.value);
    }

    attach(wire: Connection): void {
        {
            using guard = this.connected.lock();
            guard.value = copy(wire);
        }
        this.changed.wake();
    }

    failureOrClosed(): Error {
        using guard = this.failure.lock();
        if (guard.value !== null) return new Error(copy(guard.value));
        return premature();
    }

    complete(): void {
        if (this.received.load() && this.ended.load()) this.end(true, false);
    }

    end(success: boolean, upgrade: boolean): void {
        if (this.closed.load()) return;
        this.closed.store(true);
        this.idle.stop();
        this.request.stop();
        if (this.lease !== null) this.lease.value.end(success && this.persistent.load(), upgrade);
        else if (!success && !upgrade) {
            const wire = this.wire();
            if (wire !== null) wire.abort();
        }
        this.changed.wake();
        fire(this.close);
    }

    reject(error: Error): void {
        if (this.closed.load()) return;
        {
            using guard = this.failure.lock();
            if (guard.value === null) guard.value = copy(error.message);
        }
        // Only a server still needs its wire to send an error response.
        this.end(false, this.lease === null);
    }

    fail(error: Error): void {
        if (this.closed.load()) return;
        {
            using guard = this.failure.lock();
            if (guard.value !== null) return;
            guard.value = copy(error.message);
        }
        try { report(this.errors, error); }
        finally { this.end(false, false); }
    }

}

export async function finished(exchange: owned<Shared<Exchange>>): Task<void> {
    while (!exchange.value.ended.load()) {
        if (exchange.value.closed.load()) throw exchange.value.failureOrClosed();
        await exchange.value.changed.next();
    }
}

export function setIdle(exchange: Shared<Exchange>, delay: uint32): void {
    const owner = exchange.weak();
    exchange.value.idle.set(delay, move((): void => {
        const live = owner.upgrade();
        if (live !== null && !live.value.closed.load()) fire(live.value.timeout);
    }));
}

export class Input {
    readonly exchange: Shared<Exchange>;
    readonly head: Head;
    readonly body: Mutex<Decoder>;
    readonly text: Mutex<StringDecoder>;
    readonly readers: Turns;
    readonly aborted: Slot<() => void>;
    readonly closed: Slot<() => void>;
    readonly errors: Slot<(error: Error) => void>;

    constructor(exchange: owned<Shared<Exchange>>, head: owned<Head>, body: owned<Decoder>) {
        this.exchange = move(exchange);
        this.head = move(head);
        this.body = new Mutex<Decoder>(move(body));
        this.text = new Mutex<StringDecoder>(new StringDecoder());
        this.readers = new Turns();
        this.aborted = new Slot<() => void>();
        this.closed = new Slot<() => void>();
        this.errors = new Slot<(error: Error) => void>();
    }

    rest(): uint8[] {
        using guard = this.body.lock();
        return guard.value.rest();
    }

    buffered(): boolean {
        using guard = this.body.lock();
        return guard.value.buffered();
    }

    reusable(): boolean {
        using guard = this.body.lock();
        return guard.value.reusable();
    }

    done(): boolean {
        using guard = this.body.lock();
        return guard.value.done();
    }

    finish(): void {
        if (this.exchange.value.received.load() || !this.done()) return;
        this.exchange.value.received.store(true);
        this.exchange.value.request.stop();
        if (this.exchange.value.lease !== null && !this.reusable()) this.exchange.value.persistent.store(false);
        this.exchange.value.changed.wake();
        this.exchange.value.complete();
        fire(this.closed);
    }

    abort(): void {
        if (this.done() || this.exchange.value.closed.load()) return;
        this.exchange.value.end(false, false);
        fire(this.aborted);
        fire(this.closed);
    }
}

export class IncomingMessageHandle implements Copyable {
    readonly input: Shared<Input>;
    constructor(input: owned<Shared<Input>>) { this.input = move(input); }
}
