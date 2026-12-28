import { NativeAddress, addressFamily, lookup } from "./address";
import { NativeSocket, connectTo, socketOpen, socketIdle, socketClose, socketBind, socketEnd, discard, readFrom, writeTo } from "./socket";
import { Secure, TlsOptions, NativeSession, startSecure, establish, tlsIdle, readSecure, writeSecure, closeSecure, notify } from "./tls";
import { Waiters } from "../streams/wait";
import { Turns, interruptible, within } from "./turns";

export const defaultAttemptLimit: uint32 = 500;
const handshakeLimit: uint32 = 120_000;
const closeLimit: uint32 = 2_000;

export class Idle {
    readonly socket: NativeSocket;
    readonly session: NativeSession | null;

    constructor(socket: NativeSocket, session: NativeSession | null) {
        this.socket = socket;
        this.session = session;
    }
}

class Link {
    socket: NativeSocket | null;
    secure: Shared<Secure> | null;
    received: uint64;
    written: uint64;
    opening: boolean;
    ready: boolean;

    constructor() {
        this.socket = null;
        this.secure = null;
        this.received = 0;
        this.written = 0;
        this.opening = false;
        this.ready = false;
    }
}

class Transport {
    readonly socket: NativeSocket;
    readonly secure: Shared<Secure> | null;

    constructor(socket: NativeSocket, secure: Shared<Secure> | null) {
        this.socket = socket;
        this.secure = copy(secure);
    }
}

class Channel {
    readonly state: Mutex<Link>;
    readonly changed: Waiters;
    readonly closed: Shared<Atomic<boolean>>;
    readonly retired: Shared<Atomic<boolean>>;
    readonly reader: Turns;
    readonly writer: Turns;

    constructor() {
        this.state = new Mutex<Link>(new Link());
        this.changed = new Waiters();
        this.closed = new Shared<Atomic<boolean>>(new Atomic<boolean>(false));
        this.retired = new Shared<Atomic<boolean>>(new Atomic<boolean>(false));
        this.reader = new Turns();
        this.writer = new Turns();
    }

    check(): void {
        if (this.closed.value.load()) throw new Error("ABORT_ERR: Connection aborted");
    }

    start(): void {
        this.check();
        using guard = this.state.lock();
        if (guard.value.opening) throw new Error("ERR_SOCKET_ALREADY_BOUND: Connection already started");
        guard.value.opening = true;
    }

    attach(socket: NativeSocket): void {
        this.check();
        using guard = this.state.lock();
        guard.value.socket = socket;
    }

    ready(secure: Shared<Secure> | null): void {
        this.check();
        using guard = this.state.lock();
        guard.value.secure = copy(secure);
        guard.value.ready = true;
    }

    connected(): boolean {
        using guard = this.state.lock();
        return guard.value.ready;
    }

    received(count: uint32): void {
        using guard = this.state.lock();
        guard.value.received += uint64(count);
    }

    transport(): NativeSocket {
        this.check();
        using guard = this.state.lock();
        const socket = guard.value.socket;
        if (!guard.value.ready || socket === null) throw new Error("ENOTCONN: Connection is not ready");
        return socket;
    }

    current(): Transport {
        this.check();
        using guard = this.state.lock();
        const socket = guard.value.socket;
        if (!guard.value.ready || socket === null) throw new Error("ENOTCONN: Connection is not ready");
        return new Transport(socket, guard.value.secure);
    }

    tls(): Shared<Secure> | null {
        using guard = this.state.lock();
        return copy(guard.value.secure);
    }

    idle(): boolean {
        if (this.closed.value.load() || this.retired.value.load() || !this.connected()) return false;
        if (!this.reader.idle() || !this.writer.idle()) return false;
        const secure = this.tls();
        return (secure === null || tlsIdle(secure.value.session)) && socketIdle(this.transport());
    }

    release(closeSocket: boolean): void {
        if (this.closed.value.load()) return;
        this.closed.value.store(true);
        {
            using guard = this.state.lock();
            const socket = guard.value.socket;
            if (closeSocket && socket !== null) socketClose(socket);
            guard.value.ready = false;
            guard.value.secure = null;
            guard.value.socket = null;
        }
        this.changed.wake();
    }

    abort(): void { this.release(true); }
}

async function negotiate(
    channel: owned<Shared<Channel>>, socket: NativeSocket, options: owned<TlsOptions | null>, server: boolean
): Task<void> {
    if (options === null) {
        channel.value.ready(null);
        return;
    }
    const secure = startSecure(socket, options, channel.value.retired);
    const handshake = establish(copy(secure), copy(options), copy(channel.value.changed), copy(channel.value.closed));
    if (server) {
        if (!await within(move(handshake), handshakeLimit)) {
            throw new Error("ERR_TLS_HANDSHAKE_TIMEOUT: TLS handshake timeout");
        }
    } else {
        await move(handshake);
    }
    channel.value.ready(secure);
}

async function attempt(
    channel: owned<Shared<Channel>>, address: NativeAddress, limit: uint32 | null, local: NativeAddress | null
): Task<NativeSocket | null> {
    const socket = socketOpen(addressFamily(address), false);
    let connected = false;
    try {
        channel.value.attach(socket);
        if (local !== null) socketBind(socket, local);
        const pending = connectTo(socket, address);
        if (limit === null) await move(pending);
        else if (!await within(move(pending), limit)) return null;
        connected = true;
        return socket;
    } finally {
        if (!connected) socketClose(socket);
    }
}

async function open(
    channel: owned<Shared<Channel>>, found: owned<Task<NativeAddress[]>>, options: owned<TlsOptions | null>,
    limit: uint32, local: NativeAddress | null
): Task<void> {
    channel.value.start();
    let ready = false;
    try {
        const addresses = await interruptible<NativeAddress[]>(move(found), copy(channel.value.changed), copy(channel.value.closed));
        let index: uint32 = 0;
        while (index < addresses.count) {
            channel.value.check();
            const address = addresses[index];
            index += 1;
            const last = index === addresses.count;
            let socket: NativeSocket | null = null;
            try {
                socket = await attempt(copy(channel), address, last ? null : limit, local);
            } catch (error) {
                if (last) throw move(error);
                continue;
            }
            if (socket === null) continue;
            await negotiate(copy(channel), socket, move(options), false);
            ready = true;
            return;
        }
        throw new Error("ENOTFOUND: No address for this host");
    } finally {
        if (!ready) channel.value.abort();
    }
}

async function accept(channel: owned<Shared<Channel>>, socket: NativeSocket, options: owned<TlsOptions | null>): Task<void> {
    channel.value.start();
    let ready = false;
    try {
        channel.value.attach(socket);
        await negotiate(copy(channel), socket, move(options), true);
        ready = true;
    } finally {
        if (!ready) channel.value.abort();
    }
}

async function read(channel: owned<Shared<Channel>>, count: uint32): Task<uint8[] | null> {
    const ticket = channel.value.reader.join();
    try {
        const wait = channel.value.reader.wait(ticket);
        if (wait !== null) await move(wait);
        const wire = channel.value.current();
        const socket = wire.socket;
        const secure = copy(wire.secure);
        const data = secure === null ? await readFrom(socket, count) : await readSecure(move(secure), count);
        if (data !== null) channel.value.received(data.count);
        return move(data);
    } finally {
        channel.value.reader.leave(ticket);
    }
}

async function write(channel: owned<Shared<Channel>>, bytes: owned<uint8[]>, keepInput: boolean): Task<void> {
    {
        using guard = channel.value.state.lock();
        guard.value.written += uint64(bytes.count);
    }
    const ticket = channel.value.writer.join();
    let started = false;
    let done = false;
    try {
        const wait = channel.value.writer.wait(ticket);
        if (wait !== null) await move(wait);
        const wire = channel.value.current();
        const socket = wire.socket;
        const secure = copy(wire.secure);
        if (channel.value.retired.value.load()) throw new Error("EPIPE: Output is closed");
        started = true;
        if (secure === null) await writeTo(socket, move(bytes));
        else await writeSecure(move(secure), move(bytes));
        done = true;
    } finally {
        channel.value.writer.leave(ticket);
        if (started && !done) {
            if (keepInput) channel.value.retired.value.store(true);
            else channel.value.abort();
        }
    }
}

async function shutdown(channel: owned<Shared<Channel>>, closing: boolean): Task<void> {
    const wire = channel.value.current();
    const socket = wire.socket;
    const secure = copy(wire.secure);
    let complete = false;
    if (secure !== null && !channel.value.retired.value.load()) complete = await closeSecure(move(secure));
    socketEnd(socket, closing || complete);
    channel.value.retired.value.store(true);
}

async function end(channel: owned<Shared<Channel>>): Task<void> {
    const ticket = channel.value.writer.join();
    let done = false;
    try {
        const wait = channel.value.writer.wait(ticket);
        if (wait !== null) await move(wait);
        if (!channel.value.retired.value.load()) await shutdown(copy(channel), false);
        done = true;
    } finally {
        channel.value.writer.leave(ticket);
        if (!done) channel.value.abort();
    }
}

async function drain(channel: owned<Shared<Channel>>): Task<void> {
    const socket = channel.value.transport();
    await shutdown(copy(channel), true);
    const ticket = channel.value.reader.join();
    try {
        const wait = channel.value.reader.wait(ticket);
        if (wait !== null) await move(wait);
        await discard(socket);
    } finally {
        channel.value.reader.leave(ticket);
    }
}

async function close(channel: owned<Shared<Channel>>): Task<void> {
    if (channel.value.closed.value.load()) return;
    const ticket = channel.value.writer.join();
    try {
        const wait = channel.value.writer.wait(ticket);
        if (wait !== null) await move(wait);
        if (channel.value.closed.value.load()) return;
        if (channel.value.connected()) await within(drain(copy(channel)), closeLimit);
    } finally {
        channel.value.writer.leave(ticket);
        channel.value.abort();
    }
}

export class Connection implements Copyable {
    private readonly channel: Shared<Channel>;

    constructor() { this.channel = new Shared<Channel>(new Channel()); }

    connect(host: string, port: uint16, tls: TlsOptions | null): Task<void> {
        return this.connect(lookup(host, port, 0, false, 0), tls, defaultAttemptLimit);
    }

    connect(found: owned<Task<NativeAddress[]>>, tls: TlsOptions | null, limit: uint32): Task<void> {
        return this.connect(move(found), tls, limit, null);
    }

    connect(
        found: owned<Task<NativeAddress[]>>, tls: TlsOptions | null, limit: uint32, local: NativeAddress | null
    ): Task<void> {
        return open(copy(this.channel), move(found), copy(tls), limit, local);
    }

    accept(socket: NativeSocket, tls: TlsOptions | null): Task<void> {
        return accept(copy(this.channel), socket, copy(tls));
    }

    bytesRead(): uint64 {
        using guard = this.channel.value.state.lock();
        return guard.value.received;
    }

    bytesWritten(): uint64 {
        using guard = this.channel.value.state.lock();
        return guard.value.written;
    }

    idle(): boolean { return this.channel.value.idle(); }

    detach(): Idle | null {
        if (!this.idle()) {
            this.abort();
            return null;
        }
        const pair = new Idle(this.socket(), this.session());
        this.channel.value.release(false);
        return move(pair);
    }

    static restore(idle: owned<Idle>): Connection {
        const result = new Connection();
        result.channel.value.start();
        result.channel.value.attach(idle.socket);
        const session = idle.session;
        result.channel.value.ready(session === null ? null : new Shared<Secure>(new Secure(idle.socket, session, result.channel.value.retired)));
        return move(result);
    }

    socket(): NativeSocket { return this.channel.value.transport(); }

    session(): NativeSession | null {
        const secure = this.channel.value.tls();
        return secure === null ? null : secure.value.session;
    }

    read(count: uint32): Task<uint8[] | null> { return read(copy(this.channel), count); }
    write(data: owned<uint8[]>): Task<void> { return write(copy(this.channel), move(data), false); }
    upload(data: owned<uint8[]>): Task<void> { return write(copy(this.channel), move(data), true); }
    retire(): void { this.channel.value.retired.value.store(true); }
    finishNow(): void {
        try {
            const secure = this.channel.value.tls();
            if (secure !== null && !this.channel.value.retired.value.load() &&
                this.channel.value.writer.idle() && secure.value.writing.idle()) notify(secure);
        } catch {
            // A final release closes the descriptor even when the alert cannot be sent.
        } finally {
            this.channel.value.abort();
        }
    }

    end(): Task<void> { return end(copy(this.channel)); }
    close(): Task<void> { return close(copy(this.channel)); }
    abort(): void { this.channel.value.abort(); }
    closed(): boolean { return this.channel.value.closed.value.load(); }
}
