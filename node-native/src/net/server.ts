import { CloseWait } from "./closed";
import { AddressInfo, ServerOptions, checkPort } from "./addresses";
import { Connections, SocketHandle, Wire } from "./socket";
import { info, pathAddress } from "./options";
import { Listeners, dispatch, watchSource, emitError } from "../events/transport";
import { Connection } from "../network/connection";
import { TlsOptions } from "../network/context";
import { NativeAddress, addressFamily, lookup } from "../network/address";
import {
    NativeSocket, socketOpen, socketClose, socketClosed, socketName, socketListen, socketReuse, socketBind,
    acceptFrom, socketNoDelay, socketKeepAlive, socketDelay
} from "../network/socket";

const unused: uint32 = 0;
const binding: uint32 = 1;
const listening: uint32 = 2;
const draining: uint32 = 3;
const stopped: uint32 = 4;

type Accept = (socket: owned<SocketHandle>) => Task<void>;

function notify(list: Listeners<() => void>): void {
    for (const entry of list.snapshot()) {
        if (entry.value.id.load() !== 0) entry.value.handler();
    }
}

class Service {
    readonly half: boolean;
    readonly pause: boolean;
    readonly keepAlive: boolean;
    readonly keepDelay: uint32;
    readonly tls: Mutex<TlsOptions | null>;
    readonly socket: Mutex<NativeSocket | null>;
    readonly phase: Atomic<uint32>;
    readonly limit: Mutex<int32 | null>;
    readonly clients: Shared<Connections>;
    readonly connections: Listeners<Accept>;
    readonly protocol: Listeners<Accept>;
    readonly failed: Listeners<(error: Error, client: SocketHandle) => void>;
    readonly listening: Listeners<() => void>;
    readonly errors: Listeners<(error: Error) => void>;
    readonly closed: Listeners<() => void>;

    constructor(options: ServerOptions, tls: TlsOptions | null) {
        this.half = options.allowHalfOpen ?? false;
        this.pause = options.pauseOnConnect ?? false;
        this.keepAlive = options.keepAlive ?? false;
        this.keepDelay = options.keepAliveInitialDelay ?? 0;
        this.tls = new Mutex<TlsOptions | null>(copy(tls));
        this.socket = new Mutex<NativeSocket | null>(null);
        this.phase = new Atomic<uint32>(unused);
        this.limit = new Mutex<int32 | null>(null);
        this.clients = new Shared<Connections>(new Connections());
        this.connections = new Listeners<Accept>();
        this.protocol = new Listeners<Accept>();
        this.failed = new Listeners<(error: Error, client: SocketHandle) => void>();
        this.listening = new Listeners<() => void>();
        this.errors = new Listeners<(error: Error) => void>();
        this.closed = new Listeners<() => void>();
    }

    begin(): void {
        const phase = this.phase.load();
        if (phase !== unused && phase !== stopped) throw new Error("ERR_SERVER_ALREADY_LISTEN: Server is already listening");
        this.phase.store(binding);
    }

    stop(): void {
        using guard = this.socket.lock();
        const socket = replace(guard.value, null);
        if (socket !== null) socketClose(socket);
    }

    security(): TlsOptions | null {
        using guard = this.tls.lock();
        return copy(guard.value);
    }

    maximum(): int32 | null {
        using guard = this.limit.lock();
        return guard.value;
    }

    @drop
    release(this: mut<Service>): void {
        try { this.stop(); } catch { }
    }
}

function deliver(server: Shared<Service>, socket: SocketHandle, listeners: Listeners<Accept>): void {
    for (const entry of listeners.snapshot()) {
        if (entry.value.id.load() === 0) continue;
        const errors = copy(server.value.errors);
        const peer = socket.endpoint.weak();
        try {
            const task = entry.value.handler(copy(socket));
            dispatch(move(task), move((error: Error): void => {
                try { emitError(errors, error); }
                finally {
                    const endpoint = peer.upgrade();
                    if (endpoint !== null) endpoint.value.finish(endpoint.value.wire(), true);
                }
            }));
        } catch (error) {
            try { emitError(server.value.errors, error); }
            finally { socket.close(); }
        }
    }
}

async function serve(owner: owned<Weak<Service>>, socket: NativeSocket, wire: owned<Shared<Wire>>,
    options: owned<TlsOptions | null>): Task<void> {
    let connected = false;
    try {
        await wire.value.connection.accept(socket, options);
        const server = owner.upgrade();
        if (server === null) return;
        const client = new SocketHandle(copy(wire));
        connected = true;
        deliver(server, client, server.value.connections);
        if (!wire.value.destroyed.load()) deliver(server, client, server.value.protocol);
    } catch (error) {
        if (connected) throw move(error);
        const server = owner.upgrade();
        if (server === null) return;
        emitError(server.value.errors, error);
        for (const entry of server.value.failed.snapshot()) {
            if (entry.value.id.load() !== 0) entry.value.handler(error, new SocketHandle(copy(wire)));
        }
    } finally {
        if (!connected) wire.value.finish();
    }
}

function accepted(owner: Weak<Service>, socket: NativeSocket): void {
    const server = owner.upgrade();
    if (server === null) {
        socketClose(socket);
        return;
    }
    const maximum = server.value.maximum();
    const count = server.value.clients.value.count.load();
    if (maximum !== null && (maximum <= 0 || count >= uint32(maximum))) {
        socketClose(socket);
        return;
    }
    if (addressFamily(socketName(socket, false)) !== 0) {
        socketNoDelay(socket, true);
        if (server.value.keepAlive) socketKeepAlive(socket, true, server.value.keepDelay);
    }
    const state = new Wire(new Connection(), server.value.clients, server.value.half, server.value.pause);
    server.value.clients.value.count.store(count + 1);
    const task = serve(copy(owner), socket, new Shared<Wire>(move(state)), server.value.security());
    const errors = copy(server.value.errors);
    dispatch(move(task), move((error: Error): void => { emitError(errors, error); }));
}

async function receive(owner: owned<Weak<Service>>, listener: NativeSocket): Task<void> {
    while (!socketClosed(listener)) {
        try {
            const socket = await acceptFrom(listener);
            try {
                accepted(owner, socket);
            } catch (error) {
                socketClose(socket);
                report(owner, error);
            }
        } catch (error) {
            if (socketClosed(listener)) return;
            const message = error.message;
            if (!message.startsWith("EMFILE:") && !message.startsWith("ENFILE:") &&
                !message.startsWith("ENOBUFS:") && !message.startsWith("ENOMEM:")) throw move(error);
            report(owner, error);
            if (!socketClosed(listener)) await socketDelay(100);
        }
    }
}

function report(owner: Weak<Service>, error: Error): void {
    const server = owner.upgrade();
    if (server !== null) emitError(server.value.errors, error);
}

function bind(address: NativeAddress): NativeSocket {
    const family = addressFamily(address);
    const listener = socketOpen(family, false);
    try {
        if (family !== 0) socketReuse(listener, false);
        socketBind(listener, address);
        return listener;
    } catch (error) {
        socketClose(listener);
        throw move(error);
    }
}

function launch(server: Shared<Service>, listener: NativeSocket): AddressInfo {
    try {
        socketListen(listener, 511);
        const result = info(socketName(listener, false));
        {
            using guard = server.value.socket.lock();
            guard.value = listener;
        }
        server.value.phase.store(listening);
        const errors = copy(server.value.errors);
        watchSource(dispatch(receive(server.weak(), listener), move((error: Error): void => {
            emitError(errors, error);
        })));
        notify(server.value.listening);
        return move(result);
    } catch (error) {
        socketClose(listener);
        throw move(error);
    }
}

async function bindTcp(port: uint32, host: string): Task<NativeSocket> {
    if (!host.isEmpty) {
        const addresses = await lookup(host, uint16(port), 0, false, 0);
        if (addresses.count === 0) throw new Error("ENOTFOUND: No address to bind");
        return bind(addresses[0]);
    }
    try {
        return bind((await lookup("::", uint16(port), 0, false, 0))[0]);
    } catch (error) {
        if (!error.message.startsWith("EAFNOSUPPORT:") && !error.message.startsWith("EADDRNOTAVAIL:")) throw move(error);
        return bind((await lookup("0.0.0.0", uint16(port), 0, false, 0))[0]);
    }
}

async function listenTcp(server: owned<Shared<Service>>, port: uint32, host: string): Task<AddressInfo> {
    checkPort(port);
    server.value.begin();
    try {
        const listener = await bindTcp(port, host);
        return launch(server, listener);
    } catch (error) {
        server.value.phase.store(unused);
        server.value.stop();
        emitError(server.value.errors, error);
        throw move(error);
    }
}

async function listenPath(server: owned<Shared<Service>>, path: string): Task<void> {
    const address = pathAddress(path);
    server.value.begin();
    try { launch(server, bind(address)); }
    catch (error) {
        server.value.phase.store(unused);
        server.value.stop();
        emitError(server.value.errors, error);
        throw move(error);
    }
}

async function closed(server: owned<Shared<Service>>): Task<void> {
    const phase = server.value.phase.load();
    if (phase !== listening && phase !== draining) return;
    const wait = new CloseWait();
    const signal = copy(wait.ready);
    await wait.wait(server.value.closed.add(move((): void => { signal.wake(); })));
}

async function drain(server: owned<Shared<Service>>): Task<void> {
    while (server.value.clients.value.count.load() !== 0) await server.value.clients.value.changed.next();
    server.value.phase.store(stopped);
    notify(server.value.closed);
}

async function close(server: owned<Shared<Service>>): Task<void> {
    const phase = server.value.phase.load();
    if (phase === unused || phase === binding) throw new Error("ERR_SERVER_NOT_RUNNING: Server is not running");
    if (phase === stopped) return;
    if (phase === listening) {
        server.value.phase.store(draining);
        server.value.stop();
        if (server.value.clients.value.count.load() === 0) {
            await drain(move(server));
            return;
        }
        const errors = copy(server.value.errors);
        dispatch(drain(copy(server)), move((error: Error): void => { emitError(errors, error); }));
    }
    await closed(move(server));
}

export class ServerHandle implements Copyable {
    readonly source: Shared<Service>;

    constructor(options: ServerOptions, tls: TlsOptions | null) {
        this.source = new Shared<Service>(new Service(options, tls));
    }

    address(): AddressInfo | null {
        using guard = this.source.value.socket.lock();
        const socket = guard.value;
        if (socket === null) return null;
        return info(socketName(socket, false));
    }

    listen(port: uint32, host: string): Task<AddressInfo> { return listenTcp(copy(this.source), port, host); }
    listenPath(path: string): Task<void> { return listenPath(copy(this.source), path); }
    close(): Task<void> { return close(copy(this.source)); }
    closed(): Task<void> { return closed(copy(this.source)); }

    replaceTls(options: owned<TlsOptions>): void {
        let previous: TlsOptions | null = null;
        {
            using guard = this.source.value.tls.lock();
            previous = replace(guard.value, move(options));
        }
    }

    setMaxConnections(value: int32): void {
        using guard = this.source.value.limit.lock();
        guard.value = value;
    }
}
