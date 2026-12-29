import { Headers } from "node:http";
import {
    ClientHttp2Session,
    ClientHttp2Stream,
    ClientSessionOptions,
    ClientSessionRequestOptions,
    Server,
    ServerHttp2Session,
    ServerHttp2Stream,
    ServerOptions,
    Settings,
    connect,
    createServer,
} from "node:http2";

export function main(): void {
    const server = createServer();
    if (server.address() !== null) {
        throw new Error("unbound");
    }
}

// The checker validates these calls without executing host operations.

function observe<T>(value: T): void {}

function checkClientHttp2SessionRequest(subject: ClientHttp2Session, headers: Headers): void {
    subject.request(headers);
}

function checkClientHttp2SessionPing(subject: ClientHttp2Session): void {
    subject.ping();
}
function checkClientHttp2SessionSettings(subject: ClientHttp2Session): void {
    subject.settings();
}
function checkClientHttp2SessionRemoteSettings(subject: ClientHttp2Session): void {
    subject.remoteSettings();
}
function checkClientHttp2SessionClose(subject: ClientHttp2Session): void {
    subject.close();
}
function checkClientHttp2SessionDestroy(subject: ClientHttp2Session): void {
    subject.destroy();
}

function checkClientHttp2SessionSetTimeout(subject: ClientHttp2Session, milliseconds: uint32): void {
    subject.setTimeout(milliseconds);
}

function checkClientHttp2SessionOnSettings(
    subject: ClientHttp2Session,
    handler: owned<(settings: owned<Settings>) => void>,
): void {
    subject.onSettings(move(handler));
}

function checkClientHttp2SessionOnGoaway(
    subject: ClientHttp2Session,
    handler: owned<(errorCode: uint32, lastStreamID: uint32, opaqueData: owned<uint8[]>) => void>,
): void {
    subject.onGoaway(move(handler));
}

function checkClientHttp2SessionOnTimeout(subject: ClientHttp2Session, handler: owned<() => void>): void {
    subject.onTimeout(move(handler));
}

function checkClientHttp2SessionOnError(subject: ClientHttp2Session, handler: owned<(error: Error) => void>): void {
    subject.onError(move(handler));
}

function checkClientHttp2SessionOnClose(subject: ClientHttp2Session, handler: owned<() => void>): void {
    subject.onClose(move(handler));
}

function checkClientHttp2StreamResponseHeaders(subject: ClientHttp2Stream): void {
    subject.responseHeaders();
}

function checkClientHttp2StreamSendTrailers(subject: ClientHttp2Stream, headers: Headers): void {
    subject.sendTrailers(headers);
}

function checkClientHttp2StreamOnWantTrailers(subject: ClientHttp2Stream, handler: owned<() => void>): void {
    subject.onWantTrailers(move(handler));
}

function checkClientHttp2StreamRead(subject: ClientHttp2Stream): void {
    subject.read();
}
function checkClientHttp2StreamReadText(subject: ClientHttp2Stream): void {
    subject.readText();
}
function checkClientHttp2StreamWrite(subject: ClientHttp2Stream, data: string): void {
    subject.write(data);
}
function checkClientHttp2StreamEnd(subject: ClientHttp2Stream): void {
    subject.end();
}
function checkClientHttp2StreamClose(subject: ClientHttp2Stream): void {
    subject.close();
}

function checkClientHttp2StreamCloseWithCode(subject: ClientHttp2Stream, code: uint32): void {
    subject.closeWithCode(code);
}

function checkClientHttp2StreamId(subject: ClientHttp2Stream): void {
    subject.id();
}
function checkClientHttp2StreamClosed(subject: ClientHttp2Stream): void {
    subject.closed();
}
function checkClientHttp2StreamDestroyed(subject: ClientHttp2Stream): void {
    subject.destroyed();
}

function checkClientHttp2StreamSetTimeout(subject: ClientHttp2Stream, milliseconds: uint32): void {
    subject.setTimeout(milliseconds);
}

function checkClientHttp2StreamOnTrailers(
    subject: ClientHttp2Stream,
    handler: owned<(headers: owned<Headers>) => void>,
): void {
    subject.onTrailers(move(handler));
}

function checkClientHttp2StreamOnTimeout(subject: ClientHttp2Stream, handler: owned<() => void>): void {
    subject.onTimeout(move(handler));
}

function checkClientHttp2StreamOnError(subject: ClientHttp2Stream, handler: owned<(error: Error) => void>): void {
    subject.onError(move(handler));
}

function checkClientHttp2StreamOnClose(subject: ClientHttp2Stream, handler: owned<() => void>): void {
    subject.onClose(move(handler));
}

function checkClientHttp2StreamValues(subject: ClientHttp2Stream): void {
    subject.values();
}
function checkClientHttp2StreamFinished(subject: ClientHttp2Stream): void {
    subject.finished();
}

function checkClientSessionOptionsFields(subject: ClientSessionOptions): void {
    observe(subject.settings);
    observe(subject.peerMaxConcurrentStreams);
}

function checkClientSessionOptionsConstruction(): void {
    new ClientSessionOptions();
}

function checkClientSessionRequestOptionsFields(subject: ClientSessionRequestOptions): void {
    observe(subject.endStream);
    observe(subject.exclusive);
    observe(subject.waitForTrailers);
    observe(subject.timeout);
}

function checkClientSessionRequestOptionsConstruction(): void {
    new ClientSessionRequestOptions();
}
function checkServerListen(subject: Server, port: uint32): void {
    subject.listen(port);
}
function checkServerAddress(subject: Server): void {
    subject.address();
}
function checkServerClosed(subject: Server): void {
    subject.closed();
}
function checkServerClose(subject: Server): void {
    subject.close();
}
function checkServerSetTimeout(subject: Server, milliseconds: uint32): void {
    subject.setTimeout(milliseconds);
}

function checkServerOnSession(
    subject: Server,
    handler: owned<(session: owned<ServerHttp2Session>) => Task<void>>,
): void {
    subject.onSession(move(handler));
}

function checkServerOnStream(
    subject: Server,
    handler: owned<(stream: owned<ServerHttp2Stream>, headers: owned<Headers>) => Task<void>>,
): void {
    subject.onStream(move(handler));
}

function checkServerOnSessionError(subject: Server, handler: owned<(error: Error) => void>): void {
    subject.onSessionError(move(handler));
}

function checkServerOnError(subject: Server, handler: owned<(error: Error) => void>): void {
    subject.onError(move(handler));
}

function checkServerOnTimeout(subject: Server, handler: owned<() => void>): void {
    subject.onTimeout(move(handler));
}

function checkServerOnListening(subject: Server, handler: owned<() => void>): void {
    subject.onListening(move(handler));
}

function checkServerOnClose(subject: Server, handler: owned<() => void>): void {
    subject.onClose(move(handler));
}
function checkServerHttp2SessionPing(subject: ServerHttp2Session): void {
    subject.ping();
}
function checkServerHttp2SessionSettings(subject: ServerHttp2Session): void {
    subject.settings();
}
function checkServerHttp2SessionRemoteSettings(subject: ServerHttp2Session): void {
    subject.remoteSettings();
}
function checkServerHttp2SessionClose(subject: ServerHttp2Session): void {
    subject.close();
}
function checkServerHttp2SessionDestroy(subject: ServerHttp2Session): void {
    subject.destroy();
}

function checkServerHttp2SessionSetTimeout(subject: ServerHttp2Session, milliseconds: uint32): void {
    subject.setTimeout(milliseconds);
}

function checkServerHttp2SessionOnSettings(
    subject: ServerHttp2Session,
    handler: owned<(settings: owned<Settings>) => void>,
): void {
    subject.onSettings(move(handler));
}

function checkServerHttp2SessionOnGoaway(
    subject: ServerHttp2Session,
    handler: owned<(errorCode: uint32, lastStreamID: uint32, opaqueData: owned<uint8[]>) => void>,
): void {
    subject.onGoaway(move(handler));
}

function checkServerHttp2SessionOnTimeout(subject: ServerHttp2Session, handler: owned<() => void>): void {
    subject.onTimeout(move(handler));
}

function checkServerHttp2SessionOnError(subject: ServerHttp2Session, handler: owned<(error: Error) => void>): void {
    subject.onError(move(handler));
}

function checkServerHttp2SessionOnClose(subject: ServerHttp2Session, handler: owned<() => void>): void {
    subject.onClose(move(handler));
}

function checkServerHttp2StreamRespond(subject: ServerHttp2Stream, headers: Headers): void {
    subject.respond(headers);
}

function checkServerHttp2StreamAdditionalHeaders(subject: ServerHttp2Stream, headers: Headers): void {
    subject.additionalHeaders(headers);
}

function checkServerHttp2StreamSendTrailers(subject: ServerHttp2Stream, headers: Headers): void {
    subject.sendTrailers(headers);
}

function checkServerHttp2StreamOnWantTrailers(subject: ServerHttp2Stream, handler: owned<() => void>): void {
    subject.onWantTrailers(move(handler));
}

function checkServerHttp2StreamRead(subject: ServerHttp2Stream): void {
    subject.read();
}
function checkServerHttp2StreamReadText(subject: ServerHttp2Stream): void {
    subject.readText();
}
function checkServerHttp2StreamWrite(subject: ServerHttp2Stream, data: string): void {
    subject.write(data);
}
function checkServerHttp2StreamEnd(subject: ServerHttp2Stream): void {
    subject.end();
}
function checkServerHttp2StreamClose(subject: ServerHttp2Stream): void {
    subject.close();
}

function checkServerHttp2StreamCloseWithCode(subject: ServerHttp2Stream, code: uint32): void {
    subject.closeWithCode(code);
}

function checkServerHttp2StreamId(subject: ServerHttp2Stream): void {
    subject.id();
}
function checkServerHttp2StreamClosed(subject: ServerHttp2Stream): void {
    subject.closed();
}
function checkServerHttp2StreamDestroyed(subject: ServerHttp2Stream): void {
    subject.destroyed();
}

function checkServerHttp2StreamSetTimeout(subject: ServerHttp2Stream, milliseconds: uint32): void {
    subject.setTimeout(milliseconds);
}

function checkServerHttp2StreamOnTrailers(
    subject: ServerHttp2Stream,
    handler: owned<(headers: owned<Headers>) => void>,
): void {
    subject.onTrailers(move(handler));
}

function checkServerHttp2StreamOnTimeout(subject: ServerHttp2Stream, handler: owned<() => void>): void {
    subject.onTimeout(move(handler));
}

function checkServerHttp2StreamOnError(subject: ServerHttp2Stream, handler: owned<(error: Error) => void>): void {
    subject.onError(move(handler));
}

function checkServerHttp2StreamOnClose(subject: ServerHttp2Stream, handler: owned<() => void>): void {
    subject.onClose(move(handler));
}

function checkServerHttp2StreamValues(subject: ServerHttp2Stream): void {
    subject.values();
}
function checkServerHttp2StreamFinished(subject: ServerHttp2Stream): void {
    subject.finished();
}

function checkServerOptionsFields(subject: ServerOptions): void {
    observe(subject.settings);
    observe(subject.peerMaxConcurrentStreams);
}

function checkServerOptionsConstruction(): void {
    new ServerOptions();
}

function checkSettingsFields(subject: Settings): void {
    observe(subject.headerTableSize);
    observe(subject.enablePush);
    observe(subject.maxConcurrentStreams);
    observe(subject.initialWindowSize);
    observe(subject.maxFrameSize);
    observe(subject.maxHeaderListSize);
}

function checkSettingsConstruction(): void {
    new Settings();
}
function checkConnect(authority: string): void {
    connect(authority);
}
function checkCreateServer(): void {
    createServer();
}
