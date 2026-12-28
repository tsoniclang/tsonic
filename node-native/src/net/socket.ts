import { Copyable } from "lang:capabilities";
import { drop } from "lang:classes";
import { AsyncSequence } from "lang:sequences";
import { Mutex, Atomic } from "lang:threads";
import { dispatch, Listeners, emitError, emitUncaught } from "../events/transport";
import { Connection } from "common:network/connection";
import { socketName, configure, ResetOnClose, KeepAlive, NoDelay } from "common:network/socket";
import { Timeout, setTimeout } from "../timers";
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
        if (this.count.load() === 0) this.changed.wake();
    }
}

// A reconnect creates a new wire. Completions still refer to the one that started them.
export class Wire {
    readonly connection: Connection;
    readonly accepted: Shared<Connections> | null;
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
    readonly timer: Mutex<Timeout | null>;
    readonly delay: Atomic<uint32>;
    readonly highWater: uint64;
    readonly queued: Atomic<uint64>;
    readonly draining: Atomic<boolean>;

    constructor(connection: owned<Connection>, accepted: Shared<Connections> | null, half: boolean, pause: boolean) {
        this.connection = move(connection);
        this.accepted = copy(accepted);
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
        this.timer = new Mutex<Timeout | null>(null);
        this.delay = new Atomic<uint32>(0);
        this.highWater = uint64(getDefaultHighWaterMark(false));
        this.queued = new Atomic<uint64>(0);
        this.draining = new Atomic<boolean>(false);
    }

    remember(error: Error): void {
        if (this.destroyed.load()) return;
        using guard = this.failure.lock();
        if (guard.value === null) guard.value = copy(error.message);
    }

    finish(): void {
        if (this.destroyed.load()) return;
        this.destroyed.store(true);
        this.online.store(false);
        this.connection.abort();
        this.changed.wake();
        if (this.accepted !== null) this.accepted.value.leave();
        using guard = this.timer.lock();
        const previous = replace(guard.value, null);
        if (previous !== null) previous.close();
    }

    decode(data: Slice<uint8>): string {
        using guard = this.decoder.lock();
        return guard.value.write(data);
    }

    tail(): string {
        using guard = this.decoder.lock();
        return guard.value.end();
    }

    pause(value: boolean): void {
        this.paused.store(value);
        if (!value) this.changed.wake();
    }

    address(peer: boolean): AddressInfo | null {
        if (!this.online.load()) return null;
        const address = socketName(this.connection.socket(), peer);
        if (address.family === 0) return null;
        return info(address);
    }

    reset(): void {
        if (!this.online.load()) return;
        const socket = this.connection.socket();
        if (socketName(socket, false).family === 0) {
            throw new Error("ERR_INVALID_HANDLE_TYPE: Cannot reset a local socket");
        }
        configure(socket, new ResetOnClose());
    }
}

type Callback = () => Task<void>;

export class Endpoint {
    readonly current: Mutex<Shared<Wire>>;
    readonly connected: Listeners<Callback>;
    readonly timeout: Listeners<Callback>;
    readonly drain: Listeners<Callback>;
    readonly errors: Listeners<(error: Error) => void>;
    readonly closed: Listeners<(hadError: boolean) => void>;

    constructor(wire: owned<Shared<Wire>>) {
        this.current = new Mutex<Shared<Wire>>(move(wire));
        this.connected = new Listeners<Callback>();
        this.timeout = new Listeners<Callback>();
        this.drain = new Listeners<Callback>();
        this.errors = new Listeners<(error: Error) => void>();
        this.closed = new Listeners<(hadError: boolean) => void>();
    }

    wire(): Shared<Wire> {
        using guard = this.current.lock();
        return copy(guard.value);
    }

    finish(wire: Shared<Wire>, failed: boolean): void {
        if (wire.value.destroyed.load()) return;
        wire.value.finish();
        for (const entry of this.closed.snapshot()) {
            if (entry.value.id.load() !== 0) entry.value.handler(failed);
        }
    }

    @drop
    release(this: mut<Endpoint>): void {
        try { this.wire().value.finish(); } catch { }
    }
}

function fail(owner: Weak<Endpoint>, wire: Shared<Wire>, error: Error): void {
    const endpoint = owner.upgrade();
    if (endpoint === null) return;
    wire.value.remember(error);
    try { emitError(endpoint.value.errors, error); }
    finally { endpoint.value.finish(wire, true); }
}

function fire(endpoint: Shared<Endpoint>, wire: Shared<Wire>, list: Listeners<Callback>): void {
    for (const entry of list.snapshot()) {
        if (entry.value.id.load() === 0) continue;
        const errors = copy(endpoint.value.errors);
        const owner = endpoint.weak();
        const affected = wire.weak();
        try {
            const task = entry.value.handler();
            dispatch(move(task), move((error: Error): void => {
                const active = affected.upgrade();
                if (active !== null) active.value.remember(error);
                try { emitError(errors, error); }
                finally {
                    const live = owner.upgrade();
                    if (live !== null && active !== null) live.value.finish(active, true);
                }
            }));
        } catch (error) {
            wire.value.remember(error);
            try { emitUncaught(endpoint.value.errors, move(error)); }
            finally { endpoint.value.finish(wire, true); }
        }
    }
}

function deadline(owner: Weak<Endpoint>, wire: Weak<Wire>): void {
    const active = wire.upgrade();
    if (active === null || active.value.destroyed.load()) return;
    const endpoint = owner.upgrade();
    if (endpoint !== null) fire(endpoint, active, endpoint.value.timeout);
}

function touch(owner: Weak<Endpoint>, wire: Shared<Wire>, replaceTimer: boolean): void {
    const delay = wire.value.delay.load();
    if (!replaceTimer && delay === 0) return;
    using guard = wire.value.timer.lock();
    if (guard.value !== null) {
        if (!replaceTimer && !guard.value.isClosed()) {
            guard.value.refresh();
            return;
        }
        guard.value.close();
        guard.value = null;
    }
    if (delay === 0 || wire.value.destroyed.load()) return;
    const source = copy(owner);
    const state = wire.weak();
    guard.value = setTimeout(move((): void => { deadline(source, state); }), delay);
}

function begin(endpoint: Weak<Endpoint>, reconnect: boolean): Shared<Wire> {
    const live = endpoint.upgrade();
    if (live === null) throw new Error(destroyedMessage());
    using guard = live.value.current.lock();
    if (reconnect) {
        if (!guard.value.value.destroyed.load()) throw new Error("EISCONN: Socket is already connected");
        guard.value = new Shared<Wire>(new Wire(new Connection(), null, false, false));
    }
    return copy(guard.value);
}

async function dial(
    owner: owned<Weak<Endpoint>>, destination: owned<Destination>, reconnect: boolean
): Task<void> {
    const wire = begin(owner, reconnect);
    try {
        await wire.value.connection.connect(destination.addresses(), destination.limit, destination.local);
        const socket = wire.value.connection.socket();
        if (socketName(socket, false).family !== 0) configure(socket, new NoDelay(true));
        wire.value.online.store(true);
    } catch (error) {
        fail(owner, wire, error);
        throw move(error);
    }
    const live = owner.upgrade();
    if (live !== null) fire(live, wire, live.value.connected);
}

function finish(owner: Weak<Endpoint>, wire: Shared<Wire>): void {
    const endpoint = owner.upgrade();
    if (endpoint !== null) endpoint.value.finish(wire, false);
}

async function read(
    owner: owned<Weak<Endpoint>>, wire: owned<Shared<Wire>>, endOnClose: boolean
): Task<uint8[] | null> {
    if (wire.value.reading.load()) throw new Error(busyReadMessage());
    if (wire.value.eof.load()) return null;
    if (wire.value.destroyed.load()) throw new Error(destroyedMessage());
    wire.value.reading.store(true);
    try {
        while (wire.value.paused.load() && !wire.value.destroyed.load()) await wire.value.changed.next();
        const data = await wire.value.connection.read(65536);
        while (wire.value.paused.load() && !wire.value.destroyed.load()) await wire.value.changed.next();
        if (wire.value.destroyed.load()) {
            if (endOnClose) return null;
            throw new Error(prematureCloseMessage());
        }
        if (data === null) {
            wire.value.eof.store(true);
            if (!wire.value.ended.load() && !wire.value.halfOpen) {
                wire.value.ended.store(true);
                await wire.value.connection.end();
                wire.value.sent.store(true);
            }
            if (wire.value.sent.load()) finish(owner, wire);
        } else touch(owner, wire, false);
        return move(data);
    } catch (error) {
        if (wire.value.destroyed.load()) {
            if (endOnClose) return null;
            throw new Error(prematureCloseMessage());
        }
        fail(owner, wire, error);
        throw move(error);
    } finally {
        wire.value.reading.store(false);
    }
}

async function readText(owner: owned<Weak<Endpoint>>, wire: owned<Shared<Wire>>): Task<string | null> {
    while (true) {
        const bytes = await read(copy(owner), copy(wire), false);
        if (bytes === null) {
            const text = wire.value.tail();
            return text.isEmpty ? null : text;
        }
        const text = wire.value.decode(bytes);
        if (!text.isEmpty) return text;
    }
}

async function send(
    owner: owned<Weak<Endpoint>>, wire: owned<Shared<Wire>>, data: owned<uint8[] | null>, end: boolean
): Task<void> {
    if (wire.value.destroyed.load()) throw new Error(destroyedMessage());
    if (wire.value.ended.load()) throw new Error("ERR_STREAM_WRITE_AFTER_END: Output already ended");
    if (end) wire.value.ended.store(true);
    const count: uint64 = data === null ? 0 : uint64(data.count);
    const total = wire.value.queued.load() + count;
    wire.value.queued.store(total);
    if (total !== 0 && total >= wire.value.highWater) wire.value.draining.store(true);
    try {
        if (data !== null) await wire.value.connection.write(move(data));
        if (end) {
            await wire.value.connection.end();
            wire.value.sent.store(true);
        }
    } catch (error) {
        if (wire.value.destroyed.load()) throw new Error(prematureCloseMessage());
        fail(owner, wire, error);
        throw move(error);
    } finally {
        wire.value.queued.store(wire.value.queued.load() - count);
    }
    touch(owner, wire, false);
    if (!wire.value.ended.load() && wire.value.queued.load() === 0 && wire.value.draining.load()) {
        wire.value.draining.store(false);
        const live = owner.upgrade();
        if (live !== null) fire(live, wire, live.value.drain);
    }
    if (end && wire.value.eof.load()) finish(owner, wire);
}

async function complete(wire: owned<Shared<Wire>>): Task<void> {
    while (!wire.value.destroyed.load()) await wire.value.changed.next();
    using guard = wire.value.failure.lock();
    if (guard.value !== null) throw new Error(copy(guard.value));
    if (!wire.value.eof.load() || !wire.value.sent.load()) throw new Error(prematureCloseMessage());
}

export class SocketHandle implements Copyable {
    readonly endpoint: Shared<Endpoint>;

    constructor() {
        this.endpoint = new Shared<Endpoint>(new Endpoint(new Shared<Wire>(new Wire(new Connection(), null, false, false))));
    }

    constructor(wire: owned<Shared<Wire>>) {
        this.endpoint = new Shared<Endpoint>(new Endpoint(move(wire)));
    }

    wire(): Shared<Wire> { return this.endpoint.value.wire(); }

    async connect(options: ConnectOptions, reconnect: boolean): Task<void> {
        await dial(this.endpoint.weak(), new Destination(options), reconnect);
    }

    async path(path: string, reconnect: boolean): Task<void> {
        await dial(this.endpoint.weak(), new Destination(path), reconnect);
    }

    read(): Task<uint8[] | null> { return read(this.endpoint.weak(), this.wire(), false); }

    // A protocol pump owns the transport. Its local close ends a pending
    // read even if the pump itself is released before it can resume.
    readUntilClosed(): Task<uint8[] | null> { return read(this.endpoint.weak(), this.wire(), true); }
    readText(): Task<string | null> { return readText(this.endpoint.weak(), this.wire()); }
    send(data: owned<uint8[] | null>, end: boolean): Task<void> {
        return send(this.endpoint.weak(), this.wire(), move(data), end);
    }
    close(): void { this.endpoint.value.finish(this.wire(), false); }
    finished(): Task<void> { return complete(this.wire()); }
    timeout(delay: uint32): void {
        const wire = this.wire();
        wire.value.delay.store(delay);
        touch(this.endpoint.weak(), wire, true);
    }
    noDelay(value: boolean): void {
        const wire = this.wire();
        if (wire.value.online.load()) configure(wire.value.connection.socket(), new NoDelay(value));
    }
    keepAlive(enable: boolean, delay: uint32): void {
        const wire = this.wire();
        if (wire.value.online.load()) configure(wire.value.connection.socket(), new KeepAlive(enable, delay));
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
        if (!ended) handle.close();
    }
}
