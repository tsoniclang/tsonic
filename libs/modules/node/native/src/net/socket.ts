import { Atomic } from "common:atomic";
import { Mutex } from "common:mutex";
import { replace } from "common:ownership";
import { Rc, Weak } from "common:rc";
import { isEmpty } from "common:text";
import { Clone } from "lang:capabilities";
import { drop } from "lang:classes";
import { AsyncSequence } from "lang:sequences";

import { dispatch, Listeners, emitError, emitUncaught } from "../events/transport";
import { Connection } from "common:network/connection";
import { socketName, configure, ResetOnClose, KeepAlive, NoDelay } from "common:network/socket";
import { Timer, setTimeout } from "js:timers";
import { getDefaultHighWaterMark } from "../stream";
import { StringDecoder } from "../string_decoder";
import { Waiters } from "../streams/wait";
import { busyReadMessage, prematureCloseMessage, destroyedMessage } from "../stream/state";
import { AddressInfo, ConnectOptions } from "./addresses";
import { Destination, info } from "./options";

export class Connections {
    readonly count: Atomic<uint32>;
    readonly changed: Waiters;

    constructor() {
        this.count = new Atomic<uint32>(0);
        this.changed = new Waiters();
    }

    leave(): void {
        this.count.store(this.count.load() - 1);
        if (this.count.load() === 0) {
            this.changed.wake();
        }
    }
}

// A reconnect creates a new wire. Completions still refer to the one that started them.
export class Wire {
    readonly connection: Connection;
    readonly accepted: Rc<Connections> | null;
    readonly halfOpen: boolean;
    readonly paused: Atomic<boolean>;
    readonly reading: Atomic<boolean>;
    readonly eof: Atomic<boolean>;
    readonly ended: Atomic<boolean>;
    readonly sent: Atomic<boolean>;
    readonly destroyed: Atomic<boolean>;
    readonly online: Atomic<boolean>;
    readonly changed: Waiters;
    readonly failure: Mutex<string | null>;
    readonly decoder: Mutex<StringDecoder>;
    readonly timer: Mutex<Timer | null>;
    readonly delay: Atomic<uint32>;
    readonly highWater: uint64;
    readonly queued: Atomic<uint64>;
    readonly draining: Atomic<boolean>;

    constructor(connection: owned<Connection>, accepted: Rc<Connections> | null, half: boolean, pause: boolean) {
        this.connection = move(connection);
        this.accepted = accepted.clone();
        this.halfOpen = half;
        this.paused = new Atomic<boolean>(pause);
        this.reading = new Atomic<boolean>(false);
        this.eof = new Atomic<boolean>(false);
        this.ended = new Atomic<boolean>(false);
        this.sent = new Atomic<boolean>(false);
        this.destroyed = new Atomic<boolean>(false);
        this.online = new Atomic<boolean>(accepted !== null);
        this.changed = new Waiters();
        this.failure = new Mutex<string | null>(null);
        this.decoder = new Mutex<StringDecoder>(new StringDecoder());
        this.timer = new Mutex<Timer | null>(null);
        this.delay = new Atomic<uint32>(0);
        this.highWater = uint64(getDefaultHighWaterMark(false));
        this.queued = new Atomic<uint64>(0);
        this.draining = new Atomic<boolean>(false);
    }

    remember(error: Error): void {
        if (this.destroyed.load()) {
            return;
        }
        let guard = this.failure.lock();
        if (guard.value === null) {
            guard.value = error.message.clone();
        }
    }

    finish(): void {
        if (this.destroyed.load()) {
            return;
        }
        this.destroyed.store(true);
        this.online.store(false);
        this.connection.abort();
        this.changed.wake();
        if (this.accepted !== null) {
            this.accepted.value.leave();
        }
        let guard = this.timer.lock();
        const previous = replace(guard.value, null);
        if (previous !== null) {
            previous.cancel();
        }
    }

    decode(data: Slice<uint8>): string {
        let guard = this.decoder.lock();
        return guard.value.write(data);
    }

    tail(): string {
        let guard = this.decoder.lock();
        return guard.value.end();
    }

    pause(value: boolean): void {
        this.paused.store(value);
        if (!value) {
            this.changed.wake();
        }
    }

    address(peer: boolean): AddressInfo | null {
        if (!this.online.load()) {
            return null;
        }
        const address = socketName(this.connection.socket(), peer);
        if (address.family === 0) {
            return null;
        }
        return info(address);
    }

    reset(): void {
        if (!this.online.load()) {
            return;
        }
        const socket = this.connection.socket();
        if (socketName(socket, false).family === 0) {
            throw new Error("ERR_INVALID_HANDLE_TYPE: Cannot reset a local socket");
        }
        configure(socket, new ResetOnClose());
    }
}

type Callback = () => Task<void>;

export class Endpoint {
    readonly current: Mutex<Rc<Wire>>;
    readonly connected: Listeners<Callback>;
    readonly timeout: Listeners<Callback>;
    readonly drain: Listeners<Callback>;
    readonly errors: Listeners<(error: Error) => void>;
    readonly closed: Listeners<(hadError: boolean) => void>;

    constructor(wire: owned<Rc<Wire>>) {
        this.current = new Mutex<Rc<Wire>>(move(wire));
        this.connected = new Listeners<Callback>();
        this.timeout = new Listeners<Callback>();
        this.drain = new Listeners<Callback>();
        this.errors = new Listeners<(error: Error) => void>();
        this.closed = new Listeners<(hadError: boolean) => void>();
    }

    wire(): Rc<Wire> {
        let guard = this.current.lock();
        return guard.value.clone();
    }

    finish(wire: Rc<Wire>, failed: boolean): void {
        if (wire.value.destroyed.load()) {
            return;
        }
        wire.value.finish();
        for (const entry of this.closed.snapshot()) {
            if (entry.value.id.load() !== 0) {
                entry.value.handler(failed);
            }
        }
    }

    @drop
    release(this: mut<Endpoint>): void {
        try {
            this.wire().value.finish();
        } catch {}
    }
}

function fail(owner: Weak<Endpoint>, wire: Rc<Wire>, error: Error): void {
    const endpoint = owner.upgrade();
    if (endpoint === null) {
        return;
    }
    wire.value.remember(error);
    try {
        emitError(endpoint.value.errors, error);
    } finally {
        endpoint.value.finish(wire, true);
    }
}

function fire(endpoint: Rc<Endpoint>, wire: Rc<Wire>, list: Listeners<Callback>): void {
    for (const entry of list.snapshot()) {
        if (entry.value.id.load() === 0) {
            continue;
        }
        const errors = endpoint.value.errors.clone();
        const owner = endpoint.downgrade();
        const affected = wire.downgrade();
        try {
            const task = entry.value.handler();
            dispatch(
                move(task),
                move((error: Error): void => {
                    const active = affected.upgrade();
                    if (active !== null) {
                        active.value.remember(error);
                    }
                    try {
                        emitError(errors, error);
                    } finally {
                        const live = owner.upgrade();
                        if (live !== null && active !== null) {
                            live.value.finish(active, true);
                        }
                    }
                }),
            );
        } catch (error) {
            wire.value.remember(error);
            try {
                emitUncaught(endpoint.value.errors, move(error));
            } finally {
                endpoint.value.finish(wire, true);
            }
        }
    }
}

function deadline(owner: Weak<Endpoint>, wire: Weak<Wire>): void {
    const active = wire.upgrade();
    if (active === null || active.value.destroyed.load()) {
        return;
    }
    const endpoint = owner.upgrade();
    if (endpoint !== null) {
        fire(endpoint, active, endpoint.value.timeout);
    }
}

function touch(owner: Weak<Endpoint>, wire: Rc<Wire>, replaceTimer: boolean): void {
    const delay = wire.value.delay.load();
    if (!replaceTimer && delay === 0) {
        return;
    }
    let guard = wire.value.timer.lock();
    const timer: borrow<Timer | null> = guard.value;
    if (timer !== null) {
        if (!replaceTimer && !timer.isClosed()) {
            timer.refresh();
            return;
        }
        timer.cancel();
        guard.value = null;
    }
    if (delay === 0 || wire.value.destroyed.load()) {
        return;
    }
    const source = owner.clone();
    const state = wire.downgrade();
    guard.value = setTimeout(
        move((): void => {
            deadline(source, state);
        }),
        delay,
    );
}

function begin(endpoint: Weak<Endpoint>, reconnect: boolean): Rc<Wire> {
    const live = endpoint.upgrade();
    if (live === null) {
        throw new Error(destroyedMessage());
    }
    let guard = live.value.current.lock();
    if (reconnect) {
        if (!guard.value.value.destroyed.load()) {
            throw new Error("EISCONN: Socket is already connected");
        }
        guard.value = new Rc<Wire>(new Wire(new Connection(), null, false, false));
    }
    return guard.value.clone();
}

async function dial(owner: owned<Weak<Endpoint>>, destination: owned<Destination>, reconnect: boolean): Task<void> {
    const wire = begin(owner, reconnect);
    try {
        await wire.value.connection.connect(destination.addresses(), destination.limit, destination.local);
        const socket = wire.value.connection.socket();
        if (socketName(socket, false).family !== 0) {
            configure(socket, new NoDelay(true));
        }
        wire.value.online.store(true);
    } catch (error) {
        fail(owner, wire, error);
        throw move(error);
    }
    const live = owner.upgrade();
    if (live !== null) {
        fire(live, wire, live.value.connected);
    }
}

function finish(owner: Weak<Endpoint>, wire: Rc<Wire>): void {
    const endpoint = owner.upgrade();
    if (endpoint !== null) {
        endpoint.value.finish(wire, false);
    }
}

async function read(owner: owned<Weak<Endpoint>>, wire: owned<Rc<Wire>>, endOnClose: boolean): Task<uint8[] | null> {
    if (wire.value.reading.load()) {
        throw new Error(busyReadMessage());
    }
    if (wire.value.eof.load()) {
        return null;
    }
    if (wire.value.destroyed.load()) {
        throw new Error(destroyedMessage());
    }
    wire.value.reading.store(true);
    try {
        while (wire.value.paused.load() && !wire.value.destroyed.load()) {
            await wire.value.changed.next();
        }
        const data = await wire.value.connection.read(65536);
        while (wire.value.paused.load() && !wire.value.destroyed.load()) {
            await wire.value.changed.next();
        }
        if (wire.value.destroyed.load()) {
            if (endOnClose) {
                return null;
            }
            throw new Error(prematureCloseMessage());
        }
        if (data === null) {
            wire.value.eof.store(true);
            if (!wire.value.ended.load() && !wire.value.halfOpen) {
                wire.value.ended.store(true);
                await wire.value.connection.end();
                wire.value.sent.store(true);
            }
            if (wire.value.sent.load()) {
                finish(owner, wire);
            }
        } else {
            touch(owner, wire, false);
        }
        return move(data);
    } catch (error) {
        if (wire.value.destroyed.load()) {
            if (endOnClose) {
                return null;
            }
            throw new Error(prematureCloseMessage());
        }
        fail(owner, wire, error);
        throw move(error);
    } finally {
        wire.value.reading.store(false);
    }
}

async function readText(owner: owned<Weak<Endpoint>>, wire: owned<Rc<Wire>>): Task<string | null> {
    while (true) {
        const bytes = await read(owner.clone(), wire.clone(), false);
        if (bytes === null) {
            const text = wire.value.tail();
            return text.isEmpty() ? null : text;
        }
        const text = wire.value.decode(bytes);
        if (!text.isEmpty()) {
            return text;
        }
    }
}

async function send(
    owner: owned<Weak<Endpoint>>,
    wire: owned<Rc<Wire>>,
    data: owned<uint8[] | null>,
    end: boolean,
): Task<void> {
    if (wire.value.destroyed.load()) {
        throw new Error(destroyedMessage());
    }
    if (wire.value.ended.load()) {
        throw new Error("ERR_STREAM_WRITE_AFTER_END: Output already ended");
    }
    if (end) {
        wire.value.ended.store(true);
    }
    const count: uint64 = data === null ? 0 : uint64(data.len());
    const total = wire.value.queued.load() + count;
    wire.value.queued.store(total);
    if (total !== 0 && total >= wire.value.highWater) {
        wire.value.draining.store(true);
    }
    try {
        if (data !== null) {
            await wire.value.connection.write(move(data));
        }
        if (end) {
            await wire.value.connection.end();
            wire.value.sent.store(true);
        }
    } catch (error) {
        if (wire.value.destroyed.load()) {
            throw new Error(prematureCloseMessage());
        }
        fail(owner, wire, error);
        throw move(error);
    } finally {
        wire.value.queued.store(wire.value.queued.load() - count);
    }
    touch(owner, wire, false);
    if (!wire.value.ended.load() && wire.value.queued.load() === 0 && wire.value.draining.load()) {
        wire.value.draining.store(false);
        const live = owner.upgrade();
        if (live !== null) {
            fire(live, wire, live.value.drain);
        }
    }
    if (end && wire.value.eof.load()) {
        finish(owner, wire);
    }
}

async function complete(wire: owned<Rc<Wire>>): Task<void> {
    while (!wire.value.destroyed.load()) {
        await wire.value.changed.next();
    }
    let guard = wire.value.failure.lock();
    const failure = guard.value;
    if (failure !== null) {
        throw new Error(failure);
    }
    if (!wire.value.eof.load() || !wire.value.sent.load()) {
        throw new Error(prematureCloseMessage());
    }
}

export class SocketHandle implements Clone {
    readonly endpoint: Rc<Endpoint>;

    constructor() {
        this.endpoint = new Rc<Endpoint>(new Endpoint(new Rc<Wire>(new Wire(new Connection(), null, false, false))));
    }

    constructor(wire: owned<Rc<Wire>>) {
        this.endpoint = new Rc<Endpoint>(new Endpoint(move(wire)));
    }

    wire(): Rc<Wire> {
        return this.endpoint.value.wire();
    }

    async connect(options: ConnectOptions, reconnect: boolean): Task<void> {
        await dial(this.endpoint.downgrade(), new Destination(options), reconnect);
    }

    async path(path: string, reconnect: boolean): Task<void> {
        await dial(this.endpoint.downgrade(), new Destination(path), reconnect);
    }

    read(): Task<uint8[] | null> {
        return read(this.endpoint.downgrade(), this.wire(), false);
    }

    // A protocol pump owns the transport. Its local close ends a pending
    // read even if the pump itself is released before it can resume.
    readUntilClosed(): Task<uint8[] | null> {
        return read(this.endpoint.downgrade(), this.wire(), true);
    }
    readText(): Task<string | null> {
        return readText(this.endpoint.downgrade(), this.wire());
    }
    send(data: owned<uint8[] | null>, end: boolean): Task<void> {
        return send(this.endpoint.downgrade(), this.wire(), move(data), end);
    }
    close(): void {
        this.endpoint.value.finish(this.wire(), false);
    }
    finished(): Task<void> {
        return complete(this.wire());
    }
    timeout(delay: uint32): void {
        const wire = this.wire();
        wire.value.delay.store(delay);
        touch(this.endpoint.downgrade(), wire, true);
    }
    noDelay(value: boolean): void {
        const wire = this.wire();
        if (wire.value.online.load()) {
            configure(wire.value.connection.socket(), new NoDelay(value));
        }
    }
    keepAlive(enable: boolean, delay: uint32): void {
        const wire = this.wire();
        if (wire.value.online.load()) {
            configure(wire.value.connection.socket(), new KeepAlive(enable, delay));
        }
    }
}

export async function* socketValues(handle: owned<SocketHandle>): AsyncSequence<uint8[]> {
    let ended = false;
    try {
        while (true) {
            const data = await handle.read();
            if (data === null) {
                ended = true;
                return;
            }
            yield move(data);
        }
    } finally {
        if (!ended) {
            handle.close();
        }
    }
}
