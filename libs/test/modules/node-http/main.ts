import {
    Agent,
    AgentOptions,
    ClientRequest,
    Headers,
    IncomingMessage,
    METHODS,
    RequestOptions,
    STATUS_CODES,
    Server,
    ServerOptions,
    ServerResponse,
    createServer,
    get,
    globalAgent,
    request,
    validateHeaderName,
    validateHeaderValue,
} from "node:http";
import { Duplex } from "node:stream";

export function main(): void {
    const methods = METHODS();
    if (methods.len() === 0) {
        throw new Error("methods");
    }
    const codes = STATUS_CODES();
    if ((codes.get(uint32(200)) ?? "") !== "OK") {
        throw new Error("status");
    }
}

// The checker validates these calls without executing host operations.

function observe<T>(value: T): void {}

function checkAgentConstruction(): void {
    new Agent();
}
function checkAgentDestroy(subject: Agent): void {
    subject.destroy();
}

function checkAgentOptionsFields(subject: AgentOptions): void {
    observe(subject.keepAlive);
    observe(subject.keepAliveMsecs);
    observe(subject.maxSockets);
    observe(subject.maxTotalSockets);
    observe(subject.maxFreeSockets);
    observe(subject.timeout);
    observe(subject.scheduling);
}

function checkAgentOptionsConstruction(): void {
    new AgentOptions();
}

function checkClientRequestSetHeader(subject: ClientRequest, name: string, value: string): void {
    subject.setHeader(name, value);
}

function checkClientRequestSetHeaderValues(subject: ClientRequest, name: string, values: string[]): void {
    subject.setHeaderValues(name, values);
}

function checkClientRequestAppendHeader(subject: ClientRequest, name: string, value: string): void {
    subject.appendHeader(name, value);
}

function checkClientRequestGetHeader(subject: ClientRequest, name: string): void {
    subject.getHeader(name);
}

function checkClientRequestGetHeaderValues(subject: ClientRequest, name: string): void {
    subject.getHeaderValues(name);
}

function checkClientRequestRemoveHeader(subject: ClientRequest, name: string): void {
    subject.removeHeader(name);
}
function checkClientRequestFlushHeaders(subject: ClientRequest): void {
    subject.flushHeaders();
}

function checkClientRequestAddTrailers(subject: ClientRequest, headers: Headers): void {
    subject.addTrailers(headers);
}

function checkClientRequestSetNoDelay(subject: ClientRequest, noDelay: boolean): void {
    subject.setNoDelay(noDelay);
}

function checkClientRequestSetSocketKeepAlive(subject: ClientRequest, enable: boolean, initialDelay: uint32): void {
    subject.setSocketKeepAlive(enable, initialDelay);
}

function checkClientRequestWrite(subject: ClientRequest, data: string): void {
    subject.write(data);
}
function checkClientRequestEnd(subject: ClientRequest): void {
    subject.end();
}
function checkClientRequestAbort(subject: ClientRequest): void {
    subject.abort();
}
function checkClientRequestClose(subject: ClientRequest): void {
    subject.close();
}

function checkClientRequestSetTimeout(subject: ClientRequest, milliseconds: uint32): void {
    subject.setTimeout(milliseconds);
}

function checkClientRequestResponse(subject: ClientRequest): void {
    subject.response();
}

function checkClientRequestOnResponse(
    subject: ClientRequest,
    handler: owned<(response: owned<IncomingMessage>) => Task<void>>,
): void {
    subject.onResponse(move(handler));
}

function checkClientRequestOnInformation(
    subject: ClientRequest,
    handler: owned<(statusCode: uint32, headers: owned<Headers>) => void>,
): void {
    subject.onInformation(move(handler));
}

function checkClientRequestOnUpgrade(
    subject: ClientRequest,
    handler: owned<(response: owned<IncomingMessage>, socket: owned<Duplex>, head: owned<uint8[]>) => Task<void>>,
): void {
    subject.onUpgrade(move(handler));
}

function checkClientRequestOnTimeout(subject: ClientRequest, handler: owned<() => Task<void>>): void {
    subject.onTimeout(move(handler));
}

function checkClientRequestOnAbort(subject: ClientRequest, handler: owned<() => void>): void {
    subject.onAbort(move(handler));
}

function checkClientRequestOnError(subject: ClientRequest, handler: owned<(error: Error) => void>): void {
    subject.onError(move(handler));
}

function checkClientRequestOnClose(subject: ClientRequest, handler: owned<() => void>): void {
    subject.onClose(move(handler));
}

function checkClientRequestFinished(subject: ClientRequest): void {
    subject.finished();
}
function checkHeadersConstruction(): void {
    new Headers();
}
function checkHeadersGet(subject: Headers, name: string): void {
    subject.get(name);
}
function checkHeadersGetValues(subject: Headers, name: string): void {
    subject.getValues(name);
}
function checkHeadersSet(subject: mut<Headers>, name: string, value: string): void {
    subject.set(name, value);
}

function checkHeadersSetValues(subject: mut<Headers>, name: string, values: string[]): void {
    subject.setValues(name, values);
}

function checkHeadersAppend(subject: mut<Headers>, name: string, value: string): void {
    subject.append(name, value);
}

function checkHeadersHas(subject: Headers, name: string): void {
    subject.has(name);
}
function checkHeadersNames(subject: Headers): void {
    subject.names();
}
function checkHeadersRemove(subject: mut<Headers>, name: string): void {
    subject.remove(name);
}

function checkIncomingMessageFields(subject: IncomingMessage): void {
    observe(subject.method);
    observe(subject.url);
    observe(subject.statusCode);
    observe(subject.statusMessage);
    observe(subject.httpVersion);
    observe(subject.headers);
}

function checkIncomingMessageTrailers(subject: IncomingMessage): void {
    subject.trailers();
}
function checkIncomingMessageComplete(subject: IncomingMessage): void {
    subject.complete();
}
function checkIncomingMessageAborted(subject: IncomingMessage): void {
    subject.aborted();
}
function checkIncomingMessageRead(subject: IncomingMessage): void {
    subject.read();
}
function checkIncomingMessageReadText(subject: IncomingMessage): void {
    subject.readText();
}
function checkIncomingMessageClose(subject: IncomingMessage): void {
    subject.close();
}

function checkIncomingMessageSetTimeout(subject: IncomingMessage, milliseconds: uint32): void {
    subject.setTimeout(milliseconds);
}

function checkIncomingMessageOnAborted(subject: IncomingMessage, handler: owned<() => void>): void {
    subject.onAborted(move(handler));
}

function checkIncomingMessageOnTimeout(subject: IncomingMessage, handler: owned<() => void>): void {
    subject.onTimeout(move(handler));
}

function checkIncomingMessageOnError(subject: IncomingMessage, handler: owned<(error: Error) => void>): void {
    subject.onError(move(handler));
}

function checkIncomingMessageOnClose(subject: IncomingMessage, handler: owned<() => void>): void {
    subject.onClose(move(handler));
}

function checkIncomingMessageValues(subject: IncomingMessage): void {
    subject.values();
}
function checkIncomingMessageFinished(subject: IncomingMessage): void {
    subject.finished();
}
function checkMETHODS(): void {
    METHODS();
}

function checkRequestOptionsFields(subject: RequestOptions): void {
    observe(subject.agent);
    observe(subject.hostname);
    observe(subject.port);
    observe(subject.protocol);
    observe(subject.path);
    observe(subject.method);
    observe(subject.headers);
    observe(subject.timeout);
    observe(subject.setHost);
}

function checkRequestOptionsConstruction(hostname: string, port: uint32): void {
    new RequestOptions(hostname, port);
}

function checkSTATUS_CODES(): void {
    STATUS_CODES();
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
function checkServerCloseIdleConnections(subject: Server): void {
    subject.closeIdleConnections();
}
function checkServerCloseAllConnections(subject: Server): void {
    subject.closeAllConnections();
}
function checkServerKeepAliveTimeout(subject: Server): void {
    subject.keepAliveTimeout();
}

function checkServerSetKeepAliveTimeout(subject: Server, milliseconds: uint32): void {
    subject.setKeepAliveTimeout(milliseconds);
}

function checkServerHeadersTimeout(subject: Server): void {
    subject.headersTimeout();
}

function checkServerSetHeadersTimeout(subject: Server, milliseconds: uint32): void {
    subject.setHeadersTimeout(milliseconds);
}

function checkServerRequestTimeout(subject: Server): void {
    subject.requestTimeout();
}

function checkServerSetRequestTimeout(subject: Server, milliseconds: uint32): void {
    subject.setRequestTimeout(milliseconds);
}

function checkServerTimeout(subject: Server): void {
    subject.timeout();
}
function checkServerSetTimeout(subject: Server, milliseconds: uint32): void {
    subject.setTimeout(milliseconds);
}
function checkServerMaxHeadersCount(subject: Server): void {
    subject.maxHeadersCount();
}
function checkServerSetMaxHeadersCount(subject: Server, count: uint32): void {
    subject.setMaxHeadersCount(count);
}
function checkServerMaxRequestsPerSocket(subject: Server): void {
    subject.maxRequestsPerSocket();
}

function checkServerSetMaxRequestsPerSocket(subject: Server, count: uint32): void {
    subject.setMaxRequestsPerSocket(count);
}

function checkServerOnRequest(
    subject: Server,
    handler: owned<(request: owned<IncomingMessage>, response: owned<ServerResponse>) => Task<void>>,
): void {
    subject.onRequest(move(handler));
}

function checkServerOnCheckContinue(
    subject: Server,
    handler: owned<(request: owned<IncomingMessage>, response: owned<ServerResponse>) => Task<void>>,
): void {
    subject.onCheckContinue(move(handler));
}

function checkServerOnCheckExpectation(
    subject: Server,
    handler: owned<(request: owned<IncomingMessage>, response: owned<ServerResponse>) => Task<void>>,
): void {
    subject.onCheckExpectation(move(handler));
}

function checkServerOnUpgrade(
    subject: Server,
    handler: owned<(request: owned<IncomingMessage>, socket: owned<Duplex>, head: owned<uint8[]>) => Task<void>>,
): void {
    subject.onUpgrade(move(handler));
}

function checkServerOnConnect(
    subject: Server,
    handler: owned<(request: owned<IncomingMessage>, socket: owned<Duplex>, head: owned<uint8[]>) => Task<void>>,
): void {
    subject.onConnect(move(handler));
}

function checkServerOnClientError(subject: Server, handler: owned<(error: Error, socket: Duplex) => void>): void {
    subject.onClientError(move(handler));
}

function checkServerOnError(subject: Server, handler: owned<(error: Error) => void>): void {
    subject.onError(move(handler));
}

function checkServerOnListening(subject: Server, handler: owned<() => void>): void {
    subject.onListening(move(handler));
}

function checkServerOnTimeout(subject: Server, handler: owned<(socket: Duplex) => void>): void {
    subject.onTimeout(move(handler));
}

function checkServerOnClose(subject: Server, handler: owned<() => void>): void {
    subject.onClose(move(handler));
}

function checkServerOptionsFields(subject: ServerOptions): void {
    observe(subject.keepAliveTimeout);
    observe(subject.headersTimeout);
    observe(subject.requestTimeout);
    observe(subject.maxHeadersCount);
    observe(subject.maxRequestsPerSocket);
}

function checkServerOptionsConstruction(): void {
    new ServerOptions();
}

function checkServerResponseSetStatusCode(subject: ServerResponse, code: uint32): void {
    subject.setStatusCode(code);
}

function checkServerResponseStatusCode(subject: ServerResponse): void {
    subject.statusCode();
}

function checkServerResponseSetHeader(subject: ServerResponse, name: string, value: string): void {
    subject.setHeader(name, value);
}

function checkServerResponseSetHeaderValues(subject: ServerResponse, name: string, values: string[]): void {
    subject.setHeaderValues(name, values);
}

function checkServerResponseAppendHeader(subject: ServerResponse, name: string, value: string): void {
    subject.appendHeader(name, value);
}

function checkServerResponseGetHeader(subject: ServerResponse, name: string): void {
    subject.getHeader(name);
}

function checkServerResponseGetHeaderValues(subject: ServerResponse, name: string): void {
    subject.getHeaderValues(name);
}

function checkServerResponseRemoveHeader(subject: ServerResponse, name: string): void {
    subject.removeHeader(name);
}
function checkServerResponseHeadersSent(subject: ServerResponse): void {
    subject.headersSent();
}
function checkServerResponseWritableEnded(subject: ServerResponse): void {
    subject.writableEnded();
}

function checkServerResponseWriteHead(subject: ServerResponse, statusCode: uint32): void {
    subject.writeHead(statusCode);
}

function checkServerResponseWriteContinue(subject: ServerResponse): void {
    subject.writeContinue();
}

function checkServerResponseWriteEarlyHints(subject: ServerResponse, headers: Headers): void {
    subject.writeEarlyHints(headers);
}

function checkServerResponseFlushHeaders(subject: ServerResponse): void {
    subject.flushHeaders();
}

function checkServerResponseAddTrailers(subject: ServerResponse, headers: Headers): void {
    subject.addTrailers(headers);
}

function checkServerResponseWrite(subject: ServerResponse, data: string): void {
    subject.write(data);
}
function checkServerResponseEnd(subject: ServerResponse): void {
    subject.end();
}
function checkServerResponseClose(subject: ServerResponse): void {
    subject.close();
}

function checkServerResponseSetTimeout(subject: ServerResponse, milliseconds: uint32): void {
    subject.setTimeout(milliseconds);
}

function checkServerResponseOnFinish(subject: ServerResponse, handler: owned<() => void>): void {
    subject.onFinish(move(handler));
}

function checkServerResponseOnTimeout(subject: ServerResponse, handler: owned<() => void>): void {
    subject.onTimeout(move(handler));
}

function checkServerResponseOnError(subject: ServerResponse, handler: owned<(error: Error) => void>): void {
    subject.onError(move(handler));
}

function checkServerResponseOnClose(subject: ServerResponse, handler: owned<() => void>): void {
    subject.onClose(move(handler));
}

function checkServerResponseFinished(subject: ServerResponse): void {
    subject.finished();
}
function checkCreateServer(): void {
    createServer();
}
function checkGet(url: string): void {
    get(url);
}
function checkGlobalAgent(): void {
    globalAgent();
}
function checkRequest(options: RequestOptions): void {
    request(options);
}
function checkValidateHeaderName(name: string): void {
    validateHeaderName(name);
}
function checkValidateHeaderValue(name: string, value: string): void {
    validateHeaderValue(name, value);
}
