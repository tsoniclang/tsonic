import { EventSubscription } from "./events";
import { Headers } from "./http/headers";
import { AddressInfo } from "./net";
import { ServerHandle, buildServer, buildSecureServer, connectTask } from "./http2/server";
import {
    ClientSessionOptions,
    SecureServerOptions,
    ServerOptions,
    validateSecureServerOptions,
    validateServerOptions
} from "./http2/options";
import { ClientHttp2Session, ServerHttp2Session } from "./http2/sessions";
import { ServerHttp2Stream } from "./http2/streams";

export {
    Settings,
    ServerOptions,
    SecureServerOptions,
    ClientSessionOptions,
    ClientSessionRequestOptions
} from "./http2/options";
export { ClientHttp2Session, ServerHttp2Session } from "./http2/sessions";
export { ClientHttp2Stream, ServerHttp2Stream } from "./http2/streams";

export class Server {
    private readonly handle: ServerHandle;

    constructor(handle: owned<ServerHandle>) {
        this.handle = move(handle);
    }

    listen(port: uint32, host: string): Task<AddressInfo> {
        return this.handle.listen(port, host);
    }

    listen(port: uint32): Task<AddressInfo> {
        return this.handle.listen(port);
    }

    address(): AddressInfo | null {
        return this.handle.address();
    }
    closed(): Task<void> { return this.handle.closed(); }

    close(): Task<void> {
        return this.handle.close();
    }
    setTimeout(milliseconds: uint32): void {
        this.handle.setTimeout(milliseconds);
    }

    onSession(
        handler: owned<(session: owned<ServerHttp2Session>) => Task<void>>
    ): origins<EventSubscription, handler> {
        return this.handle.onSession(move(handler));
    }

    onStream(
        handler: owned<(stream: owned<ServerHttp2Stream>, headers: owned<Headers>) => Task<void>>
    ): origins<EventSubscription, handler> {
        return this.handle.onStream(move(handler));
    }

    onSessionError(handler: owned<(error: Error) => void>): origins<EventSubscription, handler> {
        return this.handle.onSessionError(move(handler));
    }

    onError(handler: owned<(error: Error) => void>): origins<EventSubscription, handler> {
        return this.handle.onError(move(handler));
    }

    onTimeout(handler: owned<() => void>): origins<EventSubscription, handler> {
        return this.handle.onTimeout(move(handler));
    }

    onListening(handler: owned<() => void>): origins<EventSubscription, handler> {
        return this.handle.onListening(move(handler));
    }

    onClose(handler: owned<() => void>): origins<EventSubscription, handler> {
        return this.handle.onClose(move(handler));
    }
}

export class SecureServer {
    private readonly server: Server;

    constructor(handle: owned<ServerHandle>) {
        this.server = new Server(move(handle));
    }

    listen(port: uint32, host: string): Task<AddressInfo> {
        return this.server.listen(port, host);
    }

    listen(port: uint32): Task<AddressInfo> {
        return this.server.listen(port);
    }

    address(): AddressInfo | null {
        return this.server.address();
    }
    closed(): Task<void> { return this.server.closed(); }

    close(): Task<void> {
        return this.server.close();
    }
    setTimeout(milliseconds: uint32): void {
        this.server.setTimeout(milliseconds);
    }

    onSession(
        handler: owned<(session: owned<ServerHttp2Session>) => Task<void>>
    ): origins<EventSubscription, handler> {
        return this.server.onSession(move(handler));
    }

    onStream(
        handler: owned<(stream: owned<ServerHttp2Stream>, headers: owned<Headers>) => Task<void>>
    ): origins<EventSubscription, handler> {
        return this.server.onStream(move(handler));
    }

    onSessionError(handler: owned<(error: Error) => void>): origins<EventSubscription, handler> {
        return this.server.onSessionError(move(handler));
    }

    onError(handler: owned<(error: Error) => void>): origins<EventSubscription, handler> {
        return this.server.onError(move(handler));
    }

    onTimeout(handler: owned<() => void>): origins<EventSubscription, handler> {
        return this.server.onTimeout(move(handler));
    }

    onListening(handler: owned<() => void>): origins<EventSubscription, handler> {
        return this.server.onListening(move(handler));
    }

    onClose(handler: owned<() => void>): origins<EventSubscription, handler> {
        return this.server.onClose(move(handler));
    }
}

function serverOf(options: ServerOptions): Server {
    validateServerOptions(options);
    return new Server(buildServer(options));
}

function secureServerOf(options: owned<SecureServerOptions>): SecureServer {
    validateSecureServerOptions(options);
    return new SecureServer(buildSecureServer(move(options)));
}

export function createServer(
    options: ServerOptions,
    onSession: owned<(session: owned<ServerHttp2Session>) => Task<void>>
): Server {
    const server = serverOf(options);
    server.onSession(move(onSession));
    return move(server);
}

export function createServer(options: ServerOptions): Server {
    return serverOf(options);
}

export function createServer(
    onSession: owned<(session: owned<ServerHttp2Session>) => Task<void>>
): Server {
    const server = serverOf(new ServerOptions());
    server.onSession(move(onSession));
    return move(server);
}

export function createServer(): Server {
    return serverOf(new ServerOptions());
}

export function createSecureServer(
    options: owned<SecureServerOptions>,
    onSession: owned<(session: owned<ServerHttp2Session>) => Task<void>>
): SecureServer {
    const server = secureServerOf(move(options));
    server.onSession(move(onSession));
    return move(server);
}

export function createSecureServer(options: owned<SecureServerOptions>): SecureServer {
    return secureServerOf(move(options));
}

export function connect(authority: string, options: ClientSessionOptions): Task<ClientHttp2Session> {
    return connectTask(authority, options);
}

export function connect(authority: string): Task<ClientHttp2Session> {
    return connectTask(authority, new ClientSessionOptions());
}
