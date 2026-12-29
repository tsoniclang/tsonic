import { Mutex } from "common:mutex";
import { Rc } from "common:rc";
import { Clone, Copy } from "lang:capabilities";

import { uint32From } from "common:numbers/exact";
import {
    HostAddressFields_Object,
    HostHttpIncomingFields_Object,
    HostHttpOutgoingFields_Object,
    HostHttpServerFields_Object,
    HostHttpStatusCodeEntry_Object,
    HostRequestFields,
    NativeAgent,
    createRequestNative as jsCreateRequestNative,
    createServerNative as jsCreateServerNative,
    headerNames,
    headerValues,
    listenServer as jsListenServer,
    messageStream,
    onRequestInformation as jsOnRequestInformation,
    outgoingRequest,
    outgoingResponse,
    readIncomingFields as jsReadIncomingFields,
    readOutgoingFields as jsReadOutgoingFields,
    readServerFields as jsReadServerFields,
    responseStatusCode as jsResponseStatusCode,
    serverAddressFields as jsServerAddressFields,
    setResponseStatusCode as jsSetResponseStatusCode,
    setServerHeadersTimeout as jsSetServerHeadersTimeout,
    setServerKeepAliveTimeout as jsSetServerKeepAliveTimeout,
    setServerMaxHeadersCount as jsSetServerMaxHeadersCount,
    setServerMaxRequestsPerSocket as jsSetServerMaxRequestsPerSocket,
    setServerRequestTimeout as jsSetServerRequestTimeout,
    setServerTimeout as jsSetServerTimeout,
    statusCodesNative as jsStatusCodesNative,
    writeHead as jsWriteHead,
} from "./handles-host.js";
export {
    NativeAgent,
    ServerHandle,
    abortRequest,
    addTrailers,
    appendOutgoingHeader,
    closeServer,
    destroyDuplex,
    destroyIncoming,
    destroyRequest,
    destroyResponse,
    duplexStream,
    emitRequestError,
    emitServerError,
    endOutgoing,
    finishFailedRequest,
    finishedMessage,
    finishedOutgoing,
    globalAgentInstance,
    guardResponse,
    guardServer,
    headerNames,
    headerValues,
    methodsNative,
    observeRequest,
    observeServer,
    onCheckContinue,
    onCheckExpectation,
    onClientError,
    onConnect,
    onListening,
    onMessageAborted,
    onMessageClose,
    onMessageError,
    onMessageTimeout,
    onRequest,
    onRequestAbort,
    onRequestClose,
    onRequestError,
    onRequestResponse,
    onRequestTimeout,
    onRequestUpgrade,
    onResponseClose,
    onResponseError,
    onResponseFinish,
    onResponseTimeout,
    onServerClose,
    onServerError,
    onServerTimeout,
    onUpgrade,
    outgoingRequest,
    outgoingResponse,
    outgoingHeaderValues,
    removeOutgoingHeader,
    requestUrlNative,
    sendBytes,
    sendText,
    setOutgoingHeader,
    writeEarlyHints,
} from "./handles-host.js";
import type { ListenerGroup } from "../events/transport";
import type {
    Server as NodeServer,
    IncomingMessage as NodeIncomingMessage,
    ServerResponse as NodeServerResponse,
    ClientRequest as NodeClientRequest,
    OutgoingMessage as NodeOutgoingMessage,
} from "http";
import type { Duplex as NodeDuplex } from "stream";
import { StringDecoder } from "../string_decoder";
import { NativeStream, StreamReader, adoptNative } from "../stream/platform";
import type { AddressFields } from "../net/addresses";

export type HttpStatusCodeEntry = { code: uint32; message: string };
export type HttpIncomingFields = {
    method: string | null;
    url: string | null;
    statusCode: uint32 | null;
    statusMessage: string | null;
    httpVersion: string;
    complete: boolean;
    aborted: boolean;
};
export type HttpOutgoingFields = { headersSent: boolean; writableEnded: boolean };
export type HttpServerFields = {
    keepAliveTimeout: uint32;
    headersTimeout: uint32;
    requestTimeout: uint32;
    timeout: uint32;
    maxHeadersCount: uint32;
    maxRequestsPerSocket: uint32;
};

export class IncomingMessageHandle implements Clone {
    readonly reader: StreamReader;
    private readonly message: NodeIncomingMessage;
    private readonly decoder: Rc<Mutex<StringDecoder>>;

    constructor(message: NodeIncomingMessage) {
        this.message = message;
        this.reader = new StreamReader(adoptNative(messageStream(message), false));
        this.decoder = new Rc<Mutex<StringDecoder>>(new Mutex<StringDecoder>(new StringDecoder()));
    }

    native(): NodeIncomingMessage {
        return this.message;
    }

    decodeWrite(data: Slice<uint8>): string {
        let guard = this.decoder.value.lock();
        return guard.value.write(data);
    }

    decodeEnd(): string {
        let guard = this.decoder.value.lock();
        return guard.value.end();
    }
}

export class ServerResponseHandle implements Copy {
    private readonly response: NodeServerResponse;
    constructor(response: NodeServerResponse) {
        this.response = response;
    }
    native(): NodeServerResponse {
        return this.response;
    }
}

export class ClientRequestHandle implements Copy {
    private readonly request: NodeClientRequest;
    constructor(request: NodeClientRequest) {
        this.request = request;
    }
    native(): NodeClientRequest {
        return this.request;
    }
}

type RequestFields = {
    hostname: string;
    port: uint32;
    protocol: string | null;
    path: string | null;
    method: string | null;
    timeout: uint32 | null;
    setHost: boolean | null;
};

export class AgentSlot {
    value: NativeAgent;
    constructor(value: NativeAgent) {
        this.value = value;
    }
}

export function statusCodesNative(): HttpStatusCodeEntry[] {
    return readHttpStatusCodeEntryList(jsStatusCodesNative());
}

export function createServerNative(
    keepAliveTimeout: uint32 | null,
    headersTimeout: uint32 | null,
    requestTimeout: uint32 | null,
): NodeServer {
    return jsCreateServerNative(
        sendUint32OrNull(keepAliveTimeout),
        sendUint32OrNull(headersTimeout),
        sendUint32OrNull(requestTimeout),
    );
}
export function readServerFields(server: NodeServer): HttpServerFields {
    return readHttpServerFields(jsReadServerFields(server));
}
export function serverAddressFields(server: NodeServer): AddressFields | null {
    return readAddressFieldsOrNull(jsServerAddressFields(server));
}
export function setServerKeepAliveTimeout(server: NodeServer, value: uint32): void {
    jsSetServerKeepAliveTimeout(server, float64(value));
}
export function setServerHeadersTimeout(server: NodeServer, value: uint32): void {
    jsSetServerHeadersTimeout(server, float64(value));
}
export function setServerRequestTimeout(server: NodeServer, value: uint32): void {
    jsSetServerRequestTimeout(server, float64(value));
}
export function setServerTimeout(server: NodeServer, value: uint32): void {
    jsSetServerTimeout(server, float64(value));
}
export function setServerMaxHeadersCount(server: NodeServer, value: uint32): void {
    jsSetServerMaxHeadersCount(server, float64(value));
}
export function setServerMaxRequestsPerSocket(server: NodeServer, value: uint32): void {
    jsSetServerMaxRequestsPerSocket(server, float64(value));
}
export function listenServer(server: NodeServer, port: uint32, host: string | null): Task<void> {
    return jsListenServer(server, float64(port), host);
}

export function readIncomingFields(message: NodeIncomingMessage): HttpIncomingFields {
    return readHttpIncomingFields(jsReadIncomingFields(message));
}

export function writeHead(response: NodeServerResponse, statusCode: uint32, names: string[], values: string[][]): void {
    jsWriteHead(response, float64(statusCode), names, values);
}

export function readOutgoingFields(message: NodeOutgoingMessage): HttpOutgoingFields {
    return readHttpOutgoingFields(jsReadOutgoingFields(message));
}
export function responseStatusCode(response: NodeServerResponse): uint32 {
    return uint32From(jsResponseStatusCode(response));
}
export function setResponseStatusCode(response: NodeServerResponse, value: uint32): void {
    jsSetResponseStatusCode(response, float64(value));
}

export function createRequestNative(
    fields: RequestFields,
    headerNames: string[],
    headerValues: string[][],
    agent: NativeAgent,
): NodeClientRequest {
    return jsCreateRequestNative(sendRequestFields(fields), headerNames, headerValues, agent);
}

export function onRequestInformation(
    request: NodeClientRequest,
    sink: owned<(statusCode: uint32, names: string[], values: string[][]) => void>,
): origins<() => void, sink> {
    const stored = move(sink);
    return jsOnRequestInformation(
        request,
        move((statusCode, names, values) => stored(uint32From(statusCode), names, values)),
    );
}

function readHttpStatusCodeEntry(item: HostHttpStatusCodeEntry_Object): HttpStatusCodeEntry {
    return {
        code: uint32From(item.code()),
        message: item.message(),
    };
}

function readHttpStatusCodeEntryList(items: HostHttpStatusCodeEntry_Object[]): HttpStatusCodeEntry[] {
    let result: HttpStatusCodeEntry[] = [];
    result.reserve(items.len());
    for (const item of items) {
        result.push(readHttpStatusCodeEntry(item));
    }
    return move(result);
}

function sendUint32OrNull(item: uint32 | null): float64 | null {
    if (item === null) {
        return null;
    }
    return float64(item);
}

function readHttpServerFields(item: HostHttpServerFields_Object): HttpServerFields {
    return {
        keepAliveTimeout: uint32From(item.keepAliveTimeout()),
        headersTimeout: uint32From(item.headersTimeout()),
        requestTimeout: uint32From(item.requestTimeout()),
        timeout: uint32From(item.timeout()),
        maxHeadersCount: uint32From(item.maxHeadersCount()),
        maxRequestsPerSocket: uint32From(item.maxRequestsPerSocket()),
    };
}

function readAddressFields(item: HostAddressFields_Object): AddressFields {
    return {
        address: item.address(),
        family: item.family(),
        port: uint32From(item.port()),
    };
}

function readAddressFieldsOrNull(item: HostAddressFields_Object | null): AddressFields | null {
    if (item === null) {
        return null;
    }
    return readAddressFields(item);
}

function readUint32OrNull(item: float64 | null): uint32 | null {
    if (item === null) {
        return null;
    }
    return uint32From(item);
}

function readHttpIncomingFields(item: HostHttpIncomingFields_Object): HttpIncomingFields {
    return {
        method: item.method(),
        url: item.url(),
        statusCode: readUint32OrNull(item.statusCode()),
        statusMessage: item.statusMessage(),
        httpVersion: item.httpVersion(),
        complete: item.complete(),
        aborted: item.aborted(),
    };
}

function readHttpOutgoingFields(item: HostHttpOutgoingFields_Object): HttpOutgoingFields {
    return {
        headersSent: item.headersSent(),
        writableEnded: item.writableEnded(),
    };
}

function sendRequestFields(item: RequestFields): HostRequestFields {
    return new HostRequestFields(
        item.hostname,
        float64(item.port),
        item.protocol,
        item.path,
        item.method,
        sendUint32OrNull(item.timeout),
        item.setHost,
    );
}
