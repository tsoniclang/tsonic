import { Rc } from "common:rc";
import { EventSubscription } from "../events";
import { AddressInfo, ConnectOptions, ServerOptions as ListenOptions } from "../net/addresses";
import { ServerHandle as Listener } from "../net/server";
import { SocketHandle } from "../net/socket";
import { URL } from "js:url";
import { Endpoint, requirePlain } from "../url/endpoint";
import { handshake, start } from "./driver";
import { Accept, Failure, Notify, Registry, Request, Session } from "./handles";
import {
    ClientSessionOptions,
    ServerOptions,
    SettingsSnapshot,
    snapshot,
    validateClientSessionOptions,
} from "./options";
import { startEngine } from "./session";
import { ClientHttp2Session } from "./sessions";

async function accept(registry: owned<Rc<Registry>>, socket: owned<SocketHandle>): Task<void> {
    const engine = startEngine(true, registry.value.maximum, registry.value.settings);
    const owner = new Rc<Session>(new Session(move(socket), engine, move(registry), ""));
    start(owner);
}

export class ServerHandle {
    private readonly listener: Listener;
    private readonly registry: Rc<Registry>;

    constructor(listener: owned<Listener>, settings: owned<SettingsSnapshot | null>, maximum: uint32 | null) {
        const server = new Rc<Registry>(new Registry(listener.source.value.errors, move(settings), maximum ?? 100));
        const registry = server.clone();
        listener.source.value.protocol.add(
            move((socket: owned<SocketHandle>): Task<void> => {
                return accept(registry.clone(), move(socket));
            }),
        );
        this.listener = move(listener);
        this.registry = move(server);
    }

    listen(port: uint32, host: string): Task<AddressInfo> {
        return this.listener.listen(port, host);
    }
    listen(port: uint32): Task<AddressInfo> {
        return this.listener.listen(port, "");
    }
    address(): AddressInfo | null {
        return this.listener.address();
    }
    closed(): Task<void> {
        return this.listener.closed();
    }
    close(): Task<void> {
        return this.listener.close();
    }
    setTimeout(milliseconds: uint32): void {
        this.registry.value.delay.store(milliseconds);
    }

    onSession(handler: owned<Accept>): origins<EventSubscription, handler> {
        return this.registry.value.sessions.add(move(handler));
    }

    onStream(handler: owned<Request>): origins<EventSubscription, handler> {
        return this.registry.value.streams.add(move(handler));
    }

    onSessionError(handler: owned<Failure>): origins<EventSubscription, handler> {
        return this.registry.value.failures.add(move(handler));
    }

    onError(handler: owned<Failure>): origins<EventSubscription, handler> {
        return this.registry.value.errors.add(move(handler));
    }

    onTimeout(handler: owned<Notify>): origins<EventSubscription, handler> {
        return this.registry.value.timeouts.add(move(handler));
    }

    onListening(handler: owned<Notify>): origins<EventSubscription, handler> {
        return this.listener.source.value.listening.add(move(handler));
    }

    onClose(handler: owned<Notify>): origins<EventSubscription, handler> {
        return this.listener.source.value.closed.add(move(handler));
    }
}

export function buildServer(options: ServerOptions): ServerHandle {
    const listener = new Listener(new ListenOptions());
    return new ServerHandle(move(listener), snapshot(options.settings), options.peerMaxConcurrentStreams);
}

export async function connectTask(authority: string, options: ClientSessionOptions): Task<ClientHttp2Session> {
    validateClientSessionOptions(options);
    const url = new URL(authority);
    requirePlain(url.protocol());
    if (url.protocol() !== "http:") {
        throw new Error("ERR_INVALID_PROTOCOL: HTTP/2 requires HTTP");
    }
    const target = new Endpoint(url);
    const engine = startEngine(false, options.peerMaxConcurrentStreams ?? 100, snapshot(options.settings));
    const socket = new SocketHandle();
    await socket.connect(new ConnectOptions(target.hostname, uint32(target.port)), false);
    const owner = new Rc<Session>(new Session(move(socket), engine, null, url.host()));
    await handshake(owner.clone());
    return new ClientHttp2Session(move(owner));
}
