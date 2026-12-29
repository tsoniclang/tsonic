import { Atomic } from "common:atomic";
import { Mutex } from "common:mutex";
import { replace } from "common:ownership";
import { Rc, Weak } from "common:rc";
import { isEmpty } from "common:text";
import { Clone } from "lang:capabilities";
import { drop } from "lang:classes";

import { hostFailure } from "common:host-failure";
import {
    TooManyOpenFiles,
    SystemFileLimit,
    NoBuffers,
    OutOfMemory,
    FamilyUnsupported,
    AddressUnavailable,
} from "common:failure";
import { CloseWait } from "./closed";
import { AddressInfo, ServerOptions, checkPort } from "./addresses";
import { Connections, SocketHandle, Wire } from "./socket";
import { info } from "./options";
import { Listeners, dispatch, emitError } from "../events/transport";
import { Connection } from "common:network/connection";
import { Address, unixAddress, lookup } from "common:network/address";
import {
    Port,
    closeSocket,
    waitPort,
    openSocket,
    socketName,
    listenOn,
    configure,
    bindSocket,
    tryAccept,
    NoDelay,
    KeepAlive,
    Reuse,
} from "common:network/socket";
import { delay } from "common:network/turns";

const unused: uint32 = 0;
const binding: uint32 = 1;
const listening: uint32 = 2;
const draining: uint32 = 3;
const stopped: uint32 = 4;

type Accept = (socket: owned<SocketHandle>) => Task<void>;

function notify(list: Listeners<() => void>): void {
    for (const entry of list.snapshot()) {
        if (entry.value.id.load() !== 0) {
            entry.value.handler();
        }
    }
}

class Service {
    readonly half: boolean;
    readonly pause: boolean;
    readonly keepAlive: boolean;
    readonly keepDelay: uint32;
    readonly socket: Mutex<Port | null>;
    readonly phase: Atomic<uint32>;
    readonly limit: Mutex<int32 | null>;
    readonly clients: Rc<Connections>;
    readonly connections: Listeners<Accept>;
    readonly protocol: Listeners<Accept>;
    readonly listening: Listeners<() => void>;
    readonly errors: Listeners<(error: Error) => void>;
    readonly closed: Listeners<() => void>;

    constructor(options: ServerOptions) {
        this.half = options.allowHalfOpen ?? false;
        this.pause = options.pauseOnConnect ?? false;
        this.keepAlive = options.keepAlive ?? false;
        this.keepDelay = options.keepAliveInitialDelay ?? 0;
        this.socket = new Mutex<Port | null>(null);
        this.phase = new Atomic<uint32>(unused);
        this.limit = new Mutex<int32 | null>(null);
        this.clients = new Rc<Connections>(new Connections());
        this.connections = new Listeners<Accept>();
        this.protocol = new Listeners<Accept>();
        this.listening = new Listeners<() => void>();
        this.errors = new Listeners<(error: Error) => void>();
        this.closed = new Listeners<() => void>();
    }

    begin(): void {
        const phase = this.phase.load();
        if (phase !== unused && phase !== stopped) {
            throw new Error("ERR_SERVER_ALREADY_LISTEN: Server is already listening");
        }
        this.phase.store(binding);
    }

    private remove(expected: Port | null): Port | null {
        let guard = this.socket.lock();
        if (expected !== null && !expected.matches(guard.value)) {
            return null;
        }
        return replace(guard.value, null);
    }

    failed(listener: Port): void {
        const socket = this.remove(listener);
        if (socket === null) {
            return;
        }
        this.phase.store(unused);
        closeSocket(socket);
    }

    stop(): void {
        const socket = this.remove(null);
        if (socket !== null) {
            closeSocket(socket);
        }
    }

    maximum(): int32 | null {
        let guard = this.limit.lock();
        return guard.value;
    }

    @drop
    release(this: mut<Service>): void {
        try {
            this.stop();
        } catch {}
    }
}

function deliver(server: Rc<Service>, socket: SocketHandle, listeners: Listeners<Accept>): void {
    for (const entry of listeners.snapshot()) {
        if (entry.value.id.load() === 0) {
            continue;
        }
        const errors = server.value.errors.clone();
        const peer = socket.endpoint.downgrade();
        try {
            const task = entry.value.handler(socket.clone());
            dispatch(
                move(task),
                move((error: Error): void => {
                    try {
                        emitError(errors, error);
                    } finally {
                        const endpoint = peer.upgrade();
                        if (endpoint !== null) {
                            endpoint.value.finish(endpoint.value.wire(), true);
                        }
                    }
                }),
            );
        } catch (error) {
            try {
                emitError(server.value.errors, error);
            } finally {
                socket.close();
            }
        }
    }
}

async function serve(owner: owned<Weak<Service>>, socket: Port, wire: owned<Rc<Wire>>): Task<void> {
    let connected = false;
    try {
        await wire.value.connection.accept(socket);
        const server = owner.upgrade();
        if (server === null) {
            return;
        }
        const client = new SocketHandle(wire.clone());
        connected = true;
        deliver(server, client, server.value.connections);
        if (!wire.value.destroyed.load()) {
            deliver(server, client, server.value.protocol);
        }
    } catch (error) {
        if (connected) {
            throw move(error);
        }
        const server = owner.upgrade();
        if (server === null) {
            return;
        }
        emitError(server.value.errors, error);
    } finally {
        if (!connected) {
            wire.value.finish();
        }
    }
}

function accepted(owner: Weak<Service>, socket: Port): void {
    const server = owner.upgrade();
    if (server === null) {
        closeSocket(socket);
        return;
    }
    const maximum = server.value.maximum();
    const count = server.value.clients.value.count.load();
    if (maximum !== null && (maximum <= 0 || count >= uint32(maximum))) {
        closeSocket(socket);
        return;
    }
    if (socketName(socket, false).family !== 0) {
        configure(socket, new NoDelay(true));
        if (server.value.keepAlive) {
            configure(socket, new KeepAlive(true, server.value.keepDelay));
        }
    }
    const state = new Wire(new Connection(), server.value.clients, server.value.half, server.value.pause);
    server.value.clients.value.count.store(count + 1);
    const task = serve(owner.clone(), socket, new Rc<Wire>(move(state)));
    const errors = server.value.errors.clone();
    dispatch(
        move(task),
        move((error: Error): void => {
            emitError(errors, error);
        }),
    );
}

function listeningOn(owner: Weak<Service>, listener: Port): boolean {
    const server = owner.upgrade();
    if (server === null || server.value.phase.load() !== listening) {
        return false;
    }
    let guard = server.value.socket.lock();
    return listener.matches(guard.value);
}

async function receive(owner: owned<Weak<Service>>, listener: Port): Task<void> {
    while (listeningOn(owner, listener)) {
        try {
            const socket = tryAccept(listener);
            if (socket === null) {
                await waitPort(listener, false);
                continue;
            }
            try {
                accepted(owner, socket);
            } catch (error) {
                closeSocket(socket);
                report(owner, error);
            }
        } catch (error) {
            if (!listeningOn(owner, listener)) {
                return;
            }
            const detail = hostFailure(error);
            if (detail === null) {
                throw move(error);
            }
            const kind = detail.kind;
            if (
                !is<TooManyOpenFiles>(kind) &&
                !is<SystemFileLimit>(kind) &&
                !is<NoBuffers>(kind) &&
                !is<OutOfMemory>(kind)
            ) {
                throw move(error);
            }
            report(owner, error);
            if (listeningOn(owner, listener)) {
                await delay(100);
            }
        }
    }
}

function report(owner: Weak<Service>, error: Error): void {
    const server = owner.upgrade();
    if (server !== null) {
        emitError(server.value.errors, error);
    }
}

function bind(address: Address): Port {
    const family = address.family;
    const listener = openSocket(family, false);
    try {
        if (family !== 0) {
            configure(listener, new Reuse(false));
        }
        bindSocket(listener, address);
        return listener;
    } catch (error) {
        closeSocket(listener);
        throw move(error);
    }
}

function launch(server: Rc<Service>, listener: Port): AddressInfo {
    let published = false;
    try {
        listenOn(listener, 511);
        const result = info(socketName(listener, false));
        {
            let guard = server.value.socket.lock();
            guard.value = listener;
        }
        published = true;
        server.value.phase.store(listening);
        const errors = server.value.errors.clone();
        dispatch(
            receive(server.downgrade(), listener),
            move((error: Error): void => {
                emitError(errors, error);
            }),
        );
        notify(server.value.listening);
        return move(result);
    } catch (error) {
        if (published) {
            server.value.failed(listener);
        } else {
            closeSocket(listener);
        }
        throw move(error);
    }
}

async function bindTcp(port: uint32, host: string): Task<Port> {
    if (!host.isEmpty()) {
        const addresses = await lookup(host, uint16(port), 0, false, 0);
        if (addresses.len() === 0) {
            throw new Error("ENOTFOUND: No address to bind");
        }
        return bind(addresses[0]);
    }
    try {
        return bind((await lookup("::", uint16(port), 0, false, 0))[0]);
    } catch (error) {
        const detail = hostFailure(error);
        if (detail === null || (!is<FamilyUnsupported>(detail.kind) && !is<AddressUnavailable>(detail.kind))) {
            throw move(error);
        }
        return bind((await lookup("0.0.0.0", uint16(port), 0, false, 0))[0]);
    }
}

async function listenTcp(server: owned<Rc<Service>>, port: uint32, host: string): Task<AddressInfo> {
    checkPort(port);
    server.value.begin();
    try {
        const listener = await bindTcp(port, host);
        return launch(server, listener);
    } catch (error) {
        if (server.value.phase.load() === binding) {
            server.value.phase.store(unused);
        }
        emitError(server.value.errors, error);
        throw move(error);
    }
}

async function listenPath(server: owned<Rc<Service>>, path: string): Task<void> {
    const address = unixAddress(path);
    server.value.begin();
    try {
        launch(server, bind(address));
    } catch (error) {
        if (server.value.phase.load() === binding) {
            server.value.phase.store(unused);
        }
        emitError(server.value.errors, error);
        throw move(error);
    }
}

async function closed(server: owned<Rc<Service>>): Task<void> {
    const phase = server.value.phase.load();
    if (phase !== listening && phase !== draining) {
        return;
    }
    const wait = new CloseWait();
    const signal = wait.ready.clone();
    await wait.wait(
        server.value.closed.add(
            move((): void => {
                signal.wake();
            }),
        ),
    );
}

async function drain(server: owned<Rc<Service>>): Task<void> {
    while (server.value.clients.value.count.load() !== 0) {
        await server.value.clients.value.changed.next();
    }
    server.value.phase.store(stopped);
    notify(server.value.closed);
}

async function close(server: owned<Rc<Service>>): Task<void> {
    const phase = server.value.phase.load();
    if (phase === unused || phase === binding) {
        throw new Error("ERR_SERVER_NOT_RUNNING: Server is not running");
    }
    if (phase === stopped) {
        return;
    }
    if (phase === listening) {
        server.value.phase.store(draining);
        server.value.stop();
        if (server.value.clients.value.count.load() === 0) {
            await drain(move(server));
            return;
        }
        const errors = server.value.errors.clone();
        dispatch(
            drain(server.clone()),
            move((error: Error): void => {
                emitError(errors, error);
            }),
        );
    }
    await closed(move(server));
}

export class ServerHandle implements Clone {
    readonly source: Rc<Service>;

    constructor(options: ServerOptions) {
        this.source = new Rc<Service>(new Service(options));
    }

    address(): AddressInfo | null {
        let guard = this.source.value.socket.lock();
        const socket = guard.value;
        if (socket === null) {
            return null;
        }
        return info(socketName(socket, false));
    }

    listen(port: uint32, host: string): Task<AddressInfo> {
        return listenTcp(this.source.clone(), port, host);
    }
    listenPath(path: string): Task<void> {
        return listenPath(this.source.clone(), path);
    }
    close(): Task<void> {
        return close(this.source.clone());
    }
    closed(): Task<void> {
        return closed(this.source.clone());
    }

    setMaxConnections(value: int32): void {
        let guard = this.source.value.limit.lock();
        guard.value = value;
    }
}
