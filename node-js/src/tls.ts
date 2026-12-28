import { CloseWait } from "./net/closed";
import type {
    Server as NodeServer,
    TLSSocket as NodeTLSSocket
} from "tls";
import {
    NativePort, NativeStream, StreamReader, adoptNative, closeNative, endNative, writeNative
} from "./stream/platform";
import { EventSubscription } from "./events";
import type {
    ReadableSource, WritableSink, StreamStage, StreamCompletion
} from "./stream/contracts";
import { AddressInfo } from "./net";
import { checkPort, AddressFields, addressInfo } from "./net/addresses";
import { isIP } from "./net/ip";
import { ContextFields, ServerFields, SecureContextHandle, ServerHandle, TLSSocketHandle, validateTicketKeys } from "./tls/handles";
import {
    ConnectOptions, PeerCertificate, SecureContextOptions, ServerOptions,
    validateConnectOptions, validateSecureContextOptions, validateServerOptions
} from "./tls/options";
import { tlsSocketValues } from "./tls/support";

export {
    ConnectOptions, PeerCertificate, SecureContextOptions, ServerOptions
} from "./tls/options";

export declare class SecureContext implements ImplicitlyCopyable {
    constructor(handle: owned<SecureContextHandle>);
}

type ClientFields = {
    host: string,
    port: uint32,
    servername: string | null,
    ca: string | null,
    cert: string | null,
    key: string | null,
    passphrase: string | null,
    ciphers: string | null,
    sigalgs: string | null,
    ecdhCurve: string | null,
    secureProtocol: string | null,
    rejectUnauthorized: boolean | null,
    minVersion: string | null,
    maxVersion: string | null
};
declare function observeSocket(source: NodeTLSSocket, task: owned<Task<void>>, onFailure: owned<(error: Error) => void>): void;
declare function observeServer(source: NodeServer, task: owned<Task<void>>, onFailure: owned<(error: Error) => void>): void;
declare function createServerNode(
    fields: ServerFields,
    sniCallback: owned<((servername: string) => SecureContext | null) | null>,
    alpnCallback: owned<((servername: string, protocols: string[]) => string | null) | null>
): NodeServer;
declare function connectNode(fields: ClientFields, pfx: string | uint8[] | null, alpnProtocols: string[] | null): NodeTLSSocket;
declare function createSecureContextNode(fields: ContextFields, pfx: string | uint8[] | null): SecureContextHandle;
declare function waitSecureConnect(socket: NodeTLSSocket): Task<void>;
declare function setSecureContextNode(server: NodeServer, fields: ContextFields, pfx: string | uint8[] | null): void;
declare function setTicketKeysNode(server: NodeServer, keys: Slice<uint8>): void;
declare function getTicketKeysNode(server: NodeServer): uint8[];
type CertificateFields = {
    subject: string, issuer: string, subjectAltName: string,
    validFrom: string, validTo: string, fingerprint256: string
};
declare function peerCertificate(socket: NodeTLSSocket): CertificateFields | null;
declare function socketCipherName(socket: NodeTLSSocket): string | null;
declare function socketProtocol(socket: NodeTLSSocket): string | null;
declare function socketAlpnProtocol(socket: NodeTLSSocket): string | null;
declare function socketServername(socket: NodeTLSSocket): string | null;
declare function socketAuthorized(socket: NodeTLSSocket): boolean | null;
declare function checkServerIdentityNative(hostname: string, fields: CertificateFields): string | null;
declare function defaultMinVersion(): string;
declare function defaultMaxVersion(): string;
declare function getCiphersNative(): string[];
declare function guardServer(server: NodeServer): void;
declare function guardSecureConnections(server: NodeServer): void;
declare function tlsStream(socket: NodeTLSSocket): NativeStream;
declare function waitListening(server: NodeServer): Task<void>;
declare function closeServer(server: NodeServer): Task<void>;
declare function getConnectionsNative(server: NodeServer): Task<uint32>;
declare function serverAddressFields(server: NodeServer): AddressFields | null;
declare function socketRemoteFields(socket: NodeTLSSocket): AddressFields | null;
declare function socketLocalFields(socket: NodeTLSSocket): AddressFields | null;
declare function socketIsConnected(socket: NodeTLSSocket): boolean;
declare function socketIsDestroyed(socket: NodeTLSSocket): boolean;
declare function socketBytesRead(socket: NodeTLSSocket): float64;
declare function socketBytesWritten(socket: NodeTLSSocket): float64;
declare function finishedSocket(socket: NodeTLSSocket): Task<void>;
declare function onSecureConnection(server: NodeServer, sink: owned<(socket: NodeTLSSocket) => void>): origins<() => void, sink>;
declare function onServerListening(server: NodeServer, sink: owned<() => void>): origins<() => void, sink>;
declare function onServerError(server: NodeServer, sink: owned<(error: Error) => void>): origins<() => void, sink>;
declare function onServerClose(server: NodeServer, sink: owned<() => void>): origins<() => void, sink>;
declare function onSocketTimeout(socket: NodeTLSSocket, sink: owned<() => void>): origins<() => void, sink>;
declare function onSocketDrain(socket: NodeTLSSocket, sink: owned<() => void>): origins<() => void, sink>;
declare function onSocketError(socket: NodeTLSSocket, sink: owned<(error: Error) => void>): origins<() => void, sink>;
declare function onSocketClose(socket: NodeTLSSocket, sink: owned<(hadError: boolean) => void>): origins<() => void, sink>;
import { ListenerHold } from "./events/transport";
declare function emitServerError(server: NodeServer, error: Error): void;
declare function emitSocketError(socket: NodeTLSSocket, error: Error): void;
declare function destroySocket(socket: NodeTLSSocket): void;

export class Server {
    private readonly handle: ServerHandle;
    private readonly listeners: ListenerHold;

    constructor(handle: owned<ServerHandle>) {
        this.handle = move(handle);
        this.listeners = new ListenerHold(this.handle.holdListeners());
        const native = this.handle.native();
        guardServer(native);
        guardSecureConnections(native);
    }

    listen(port: uint32, host: string): Task<AddressInfo> {
        return this.listenTcp(port, host);
    }

    listen(port: uint32): Task<AddressInfo> {
        return this.listenTcp(port, null);
    }

    address(): AddressInfo | null { return addressInfo(serverAddressFields(this.handle.native())); }
    async closed(): Task<void> {
        if (!this.handle.isOpen()) return;
        const wait = new CloseWait();
        const signal = copy(wait.ready);
        await wait.wait(this.onClose(move((): void => { signal.wake(); })));
    }

    close(): Task<void> { return this.closeTask(); }

    async getConnections(): Task<uint32> {
        const native = this.handle.native();
        const count = await getConnectionsNative(native);
        return count;
    }

    setSecureContext(options: ServerOptions): void {
        validateServerOptions(options);
        if (options.ticketKeys !== null) validateTicketKeys(options.ticketKeys);
        const native = this.handle.native();
        setSecureContextNode(native, {
            key: options.key,
            cert: options.cert,
            ca: options.ca,
            passphrase: options.passphrase,
            ciphers: options.ciphers,
            sigalgs: options.sigalgs,
            ecdhCurve: options.ecdhCurve,
            secureProtocol: options.secureProtocol,
            minVersion: options.minVersion,
            maxVersion: options.maxVersion
        }, options.pfx);
        if (options.ticketKeys !== null) setTicketKeysNode(native, options.ticketKeys);
    }

    setTicketKeys(keys: Slice<uint8>): void {
        validateTicketKeys(keys);
        setTicketKeysNode(this.handle.native(), keys);
    }

    getTicketKeys(): uint8[] { return getTicketKeysNode(this.handle.native()); }

    onSecureConnection(
        handler: owned<(socket: owned<TLSSocket>) => Task<void>>
    ): origins<EventSubscription, handler> {
        const sink = secureConnectionSink(this.handle.native(), move(handler));
        const remove = onSecureConnection(this.handle.native(), move(sink));
        return new EventSubscription(move(remove));
    }

    onListening(handler: owned<() => void>): origins<EventSubscription, handler> {
        const callback = move(handler);
        const remove = onServerListening(this.handle.native(), move(callback));
        return new EventSubscription(move(remove));
    }

    onError(handler: owned<(error: Error) => void>): origins<EventSubscription, handler> {
        const callback = move(handler);
        const remove = onServerError(this.handle.native(), move(callback));
        return new EventSubscription(move(remove));
    }

    onClose(handler: owned<() => void>): origins<EventSubscription, handler> {
        const callback = move(handler);
        const remove = onServerClose(this.handle.native(), move(callback));
        return new EventSubscription(move(remove));
    }

    private async listenTcp(port: uint32, host: string | null): Task<AddressInfo> {
        checkPort(port);
        const handle = this.handle;
        if (handle.isOpen()) {
            throw new Error("ERR_SERVER_ALREADY_LISTEN: Listen method has been called more than once without closing");
        }
        const native = handle.native();
        if (host === null) native.listen(float64(port));
        else native.listen(float64(port), host);
        await waitListening(native);
        const info = addressInfo(serverAddressFields(native));
        if (info === null) throw new Error("ERR_SERVER_NOT_RUNNING: The server has no address");
        return move(info);
    }

    private async closeTask(): Task<void> {
        const handle = this.handle;
        if (handle.wasClosed()) return;
        if (!handle.isOpen()) throw new Error("ERR_SERVER_NOT_RUNNING: Server is not running");
        await closeServer(handle.native());
    }
}

export class TLSSocket implements ReadableSource, WritableSink, StreamStage, StreamCompletion {
    private readonly handle: TLSSocketHandle;
    private readonly port: NativePort;
    private readonly reader: StreamReader;

    constructor(handle: owned<TLSSocketHandle>) {
        this.handle = move(handle);
        const port = adoptNative(tlsStream(this.handle.native()), true);
        this.port = copy(port);
        this.reader = new StreamReader(move(port));
    }

    read(): Task<uint8[] | null> { return this.reader.read(); }

    async readText(): Task<string | null> {
        const handle = this.handle;
        const chunk = await this.reader.read();
        if (chunk === null) {
            const tail = handle.decodeEnd();
            if (tail.isEmpty) return null;
            return tail;
        }
        return handle.decodeWrite(chunk);
    }

    write(data: owned<uint8[]>): Task<void> { return writeNative(this.port, move(data)); }
    write(data: string): Task<void> { const bytes = data.toBytes(); return writeNative(this.port, move(bytes)); }
    end(): Task<void> { return endNative(this.port); }

    async end(data: string): Task<void> {
        const bytes = data.toBytes();
        const port = copy(this.port);
        await writeNative(port, move(bytes));
        await endNative(port);
    }

    async end(data: owned<uint8[]>): Task<void> {
        const port = copy(this.port);
        await writeNative(port, move(data));
        await endNative(port);
    }

    close(): void { closeNative(this.port); }
    pause(): void { this.reader.pause(); }
    resume(): void { this.reader.resume(); }

    setNoDelay(noDelay: boolean): void { this.handle.native().setNoDelay(noDelay); }
    setKeepAlive(enable: boolean, initialDelay: uint32): void {
        this.handle.native().setKeepAlive(enable, float64(initialDelay));
    }
    setTimeout(milliseconds: uint32): void {
        this.handle.native().setTimeout(float64(milliseconds));
    }

    isConnected(): boolean { return socketIsConnected(this.handle.native()); }
    isDestroyed(): boolean { return socketIsDestroyed(this.handle.native()); }
    authorized(): boolean | null { return socketAuthorized(this.handle.native()); }
    getProtocol(): string | null { return socketProtocol(this.handle.native()); }
    getCipherName(): string | null { return socketCipherName(this.handle.native()); }
    getAlpnProtocol(): string | null { return socketAlpnProtocol(this.handle.native()); }

    getPeerCertificate(): PeerCertificate | null {
        const native = this.handle.native();
        const cert = peerCertificate(native);
        if (cert === null) return null;
        return new PeerCertificate(
            cert.subject, cert.issuer, cert.subjectAltName,
            cert.validFrom, cert.validTo, cert.fingerprint256
        );
    }

    getServername(): string | null { return socketServername(this.handle.native()); }


    remoteAddress(): AddressInfo | null {
        const native = this.handle.native();
        return addressInfo(socketRemoteFields(native));
    }

    localAddress(): AddressInfo | null {
        const native = this.handle.native();
        return addressInfo(socketLocalFields(native));
    }

    bytesRead(): int64 { return int64(socketBytesRead(this.handle.native())); }
    bytesWritten(): int64 { return int64(socketBytesWritten(this.handle.native())); }

    onTimeout(handler: owned<() => Task<void>>): origins<EventSubscription, handler> {
        const sink = tlsTaskSink(this.handle.native(), move(handler));
        const remove = onSocketTimeout(this.handle.native(), move(sink));
        return new EventSubscription(move(remove));
    }

    onDrain(handler: owned<() => Task<void>>): origins<EventSubscription, handler> {
        const sink = tlsTaskSink(this.handle.native(), move(handler));
        const remove = onSocketDrain(this.handle.native(), move(sink));
        return new EventSubscription(move(remove));
    }

    onError(handler: owned<(error: Error) => void>): origins<EventSubscription, handler> {
        const callback = move(handler);
        const remove = onSocketError(this.handle.native(), move(callback));
        return new EventSubscription(move(remove));
    }

    onClose(handler: owned<(hadError: boolean) => void>): origins<EventSubscription, handler> {
        const callback = move(handler);
        const remove = onSocketClose(this.handle.native(), move(callback));
        return new EventSubscription(move(remove));
    }

    values(): AsyncSequence<uint8[]> {
        return tlsSocketValues(copy(this.port), copy(this.reader));
    }

    finished(): Task<void> { return finishedSocket(this.handle.native()); }
}

export function createServer(
    options: owned<ServerOptions>,
    secureConnectionListener: owned<(socket: owned<TLSSocket>) => Task<void>>
): Server {
    const server = buildServer(move(options));
    server.onSecureConnection(move(secureConnectionListener));
    return move(server);
}

export function createServer(options: owned<ServerOptions>): Server {
    return buildServer(move(options));
}

export function connect(options: ConnectOptions): Task<TLSSocket> {
    return connectOptionsTask(options);
}

export async function connect(port: uint32, host: string): Task<TLSSocket> {
    let options = new ConnectOptions(host, port);
    options.servername = isIP(host) === 0 ? host : null;
    return await connectOptionsTask(options);
}

export function createSecureContext(options: SecureContextOptions): SecureContext {
    validateSecureContextOptions(options);
    const native = createSecureContextNode({
        key: options.key,
        cert: options.cert,
        ca: options.ca,
        passphrase: options.passphrase,
        ciphers: options.ciphers,
        sigalgs: options.sigalgs,
        ecdhCurve: options.ecdhCurve,
        secureProtocol: options.secureProtocol,
        minVersion: options.minVersion,
        maxVersion: options.maxVersion
    }, options.pfx);
    return new SecureContext(native);
}

export function DEFAULT_MIN_VERSION(): string { return defaultMinVersion(); }
export function DEFAULT_MAX_VERSION(): string { return defaultMaxVersion(); }
export function getCiphers(): string[] { return getCiphersNative(); }

export function checkServerIdentity(hostname: string, certificate: PeerCertificate): Error | null {
    const text = checkServerIdentityNative(hostname, {
        subject: certificate.subject,
        issuer: certificate.issuer,
        subjectAltName: certificate.subjectAltName,
        validFrom: certificate.validFrom,
        validTo: certificate.validTo,
        fingerprint256: certificate.fingerprint256
    });
    if (text === null) return null;
    return new Error(text);
}

function buildServer(options: owned<ServerOptions>): Server {
    validateServerOptions(options);
    if (options.ticketKeys !== null) validateTicketKeys(options.ticketKeys);
    const select = replace(options.sniCallback, null);
    const negotiate = replace(options.alpnCallback, null);
    const native = createServerNode({
        key: options.key,
        cert: options.cert,
        pfx: replace(options.pfx, null),
        ca: options.ca,
        passphrase: options.passphrase,
        requestCert: options.requestCert,
        rejectUnauthorized: options.rejectUnauthorized,
        minVersion: options.minVersion,
        maxVersion: options.maxVersion,
        ciphers: options.ciphers,
        sigalgs: options.sigalgs,
        ecdhCurve: options.ecdhCurve,
        secureProtocol: options.secureProtocol,
        ticketKeys: replace(options.ticketKeys, null),
        alpnProtocols: replace(options.alpnProtocols, null)
    }, move(select), move(negotiate));
    return new Server(new ServerHandle(native));
}

async function connectOptionsTask(options: ConnectOptions): Task<TLSSocket> {
    validateConnectOptions(options);
    const native = connectNode({
        host: options.host,
        port: options.port,
        servername: options.servername,
        ca: options.ca,
        cert: options.cert,
        key: options.key,
        passphrase: options.passphrase,
        ciphers: options.ciphers,
        sigalgs: options.sigalgs,
        ecdhCurve: options.ecdhCurve,
        secureProtocol: options.secureProtocol,
        rejectUnauthorized: options.rejectUnauthorized,
        minVersion: options.minVersion,
        maxVersion: options.maxVersion
    }, options.pfx, options.alpnProtocols);
    try {
        await waitSecureConnect(native);
    } catch (error) {
        destroySocket(native);
        throw move(error);
    }
    return new TLSSocket(new TLSSocketHandle(native));
}

function reportServerFailure(server: NodeServer, socket: NodeTLSSocket, error: Error): void {
    try {
        emitServerError(server, error);
    } finally {
        destroySocket(socket);
    }
}

function reportSocketFailure(socket: NodeTLSSocket, error: Error): void {
    try {
        emitSocketError(socket, error);
    } finally {
        destroySocket(socket);
    }
}

function secureConnectionSink(
    server: NodeServer,
    handler: owned<(socket: owned<TLSSocket>) => Task<void>>
): origins<(socket: NodeTLSSocket) => void, handler> {
    const capturedServer = server;
    const callback = move(handler);
    return move((raw: NodeTLSSocket) => {
        const accepted = new TLSSocket(new TLSSocketHandle(raw));
        const failureServer = capturedServer;
        const failureSocket = raw;
        try {
            const task = callback(move(accepted));
            observeServer(failureServer,
                move(task),
                move((error: Error) => reportServerFailure(failureServer, failureSocket, error))
            );
        } catch (error) {
            reportServerFailure(capturedServer, raw, error);
        }
    });
}

function tlsTaskSink(
    native: NodeTLSSocket,
    handler: owned<() => Task<void>>
): origins<() => void, handler> {
    const captured = native;
    const callback = move(handler);
    return move(() => {
        const failureSocket = captured;
        try {
            const task = callback();
            observeSocket(failureSocket,
                move(task),
                move((error: Error) => reportSocketFailure(failureSocket, error))
            );
        } catch (error) {
            reportSocketFailure(captured, error);
        }
    });
}
