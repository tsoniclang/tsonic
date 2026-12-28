import { EventSubscription } from "../events";
import { AddressInfo, ConnectOptions, ServerOptions as ListenOptions } from "../net/addresses";
import { ServerHandle as Listener } from "../net/server";
import { SocketHandle } from "../net/socket";
import { TlsOptions } from "../network/context";
import { buildServer as secureListener } from "../tls/handles";
import { ConnectOptions as SecureOptions, ServerOptions as TlsServerOptions } from "../tls/options";
import { clientOptions } from "../tls/settings";
import { URL } from "../url";
import { Endpoint } from "../url/endpoint";
import { checkTransport, handshake, start } from "./driver";
import { Accept, Failure, Notify, Registry, Request, Session } from "./handles";
import {
    ClientSessionOptions, SecureServerOptions, ServerOptions, SettingsSnapshot, snapshot, validateClientSessionOptions
} from "./options";
import { startEngine } from "./session";
import { ClientHttp2Session } from "./sessions";

async function accept(registry: owned<Shared<Registry>>, socket: owned<SocketHandle>): Task<void> {
    checkTransport(socket);
    const engine = startEngine(true, registry.value.maximum, registry.value.settings);
    const owner = new Shared<Session>(new Session(move(socket), engine, move(registry), "", false));
    start(owner);
}

export class ServerHandle {
    private readonly listener: Listener;
    private readonly registry: Shared<Registry>;

    constructor(listener: owned<Listener>, settings: owned<SettingsSnapshot | null>, maximum: uint32 | null) {
        const server = new Shared<Registry>(new Registry(listener.source.value.errors, move(settings), maximum ?? 100));
        const registry = copy(server);
        listener.source.value.protocol.add(move((socket: owned<SocketHandle>): Task<void> => {
            return accept(copy(registry), move(socket));
        }));
        this.listener = move(listener);
        this.registry = move(server);
    }

    listen(port: uint32, host: string): Task<AddressInfo> { return this.listener.listen(port, host); }
    listen(port: uint32): Task<AddressInfo> { return this.listener.listen(port, ""); }
    address(): AddressInfo | null { return this.listener.address(); }
    closed(): Task<void> { return this.listener.closed(); }
    close(): Task<void> { return this.listener.close(); }
    setTimeout(milliseconds: uint32): void { this.registry.value.delay.store(milliseconds); }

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
    const listener = new Listener(new ListenOptions(), null);
    return new ServerHandle(move(listener), snapshot(options.settings), options.peerMaxConcurrentStreams);
}

export function buildSecureServer(options: owned<SecureServerOptions>): ServerHandle {
    let settings = new TlsServerOptions(copy(options.key), copy(options.cert));
    settings.ca = options.ca;
    settings.passphrase = options.passphrase;
    settings.minVersion = options.minVersion;
    settings.maxVersion = options.maxVersion;
    settings.sniCallback = replace(options.sniCallback, null);
    if (options.alpnProtocols === null) settings.alpnProtocols = ["h2"];
    else settings.alpnProtocols = replace(options.alpnProtocols, null);
    const listener = secureListener(move(settings));
    return new ServerHandle(copy(listener.server), snapshot(options.settings), options.peerMaxConcurrentStreams);
}

function security(target: Endpoint, options: ClientSessionOptions): TlsOptions | null {
    if (!target.secure) return null;
    let config = new SecureOptions(target.hostname, uint32(target.port));
    config.servername = options.servername;
    config.ca = options.ca;
    config.cert = options.cert;
    config.key = options.key;
    config.passphrase = options.passphrase;
    config.minVersion = options.minVersion;
    config.maxVersion = options.maxVersion;
    config.rejectUnauthorized = options.rejectUnauthorized;
    config.alpnProtocols = ["h2"];
    return clientOptions(config);
}

export async function connectTask(authority: string, options: ClientSessionOptions): Task<ClientHttp2Session> {
    validateClientSessionOptions(options);
    const url = new URL(authority);
    if (url.protocol() !== "https:" && url.protocol() !== "http:") {
        throw new Error("ERR_INVALID_PROTOCOL: HTTP/2 requires HTTP or HTTPS");
    }
    const target = new Endpoint(url);
    const tls = security(target, options);
    const engine = startEngine(false, options.peerMaxConcurrentStreams ?? 100, snapshot(options.settings));
    const socket = new SocketHandle();
    await socket.connect(new ConnectOptions(target.hostname, uint32(target.port)), tls, false);
    checkTransport(socket);
    const owner = new Shared<Session>(new Session(move(socket), engine, null, url.host(), target.secure));
    await handshake(copy(owner));
    return new ClientHttp2Session(move(owner));
}
