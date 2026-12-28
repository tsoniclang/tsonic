import type { ListenerGroup } from "../events/transport";
import type {
    Server as NodeServer,
    IncomingMessage as NodeIncomingMessage,
    ServerResponse as NodeServerResponse,
    ClientRequest as NodeClientRequest,
    OutgoingMessage as NodeOutgoingMessage
} from "http";
import type { Duplex as NodeDuplex } from "stream";
import { StringDecoder } from "../string_decoder";
import { NativeStream, StreamReader, adoptNative } from "../stream/platform";
import type { AddressFields } from "../net/addresses";

export type HttpStatusCodeEntry = { code: uint32, message: string };
export type HttpIncomingFields = {
    method: string | null,
    url: string | null,
    statusCode: uint32 | null,
    statusMessage: string | null,
    httpVersion: string,
    complete: boolean,
    aborted: boolean
};
export type HttpOutgoingFields = { headersSent: boolean, writableEnded: boolean };
export type HttpServerFields = {
    keepAliveTimeout: uint32,
    headersTimeout: uint32,
    requestTimeout: uint32,
    timeout: uint32,
    maxHeadersCount: uint32,
    maxRequestsPerSocket: uint32
};

export declare class ServerHandle implements ImplicitlyCopyable {
    holdListeners(): ListenerGroup;
    constructor(server: NodeServer);
    native(): NodeServer;
    isOpen(): boolean;
    wasClosed(): boolean;
}

export class IncomingMessageHandle implements Copyable {
    readonly reader: StreamReader;
    private readonly message: NodeIncomingMessage;
    private readonly decoder: Shared<Mutex<StringDecoder>>;

    constructor(message: NodeIncomingMessage) {
        this.message = message;
        this.reader = new StreamReader(adoptNative(messageStream(message), false));
        this.decoder = new Shared<Mutex<StringDecoder>>(new Mutex<StringDecoder>(new StringDecoder()));
    }

    native(): NodeIncomingMessage { return this.message; }

    decodeWrite(data: Slice<uint8>): string {
        using guard = this.decoder.value.lock();
        return guard.value.write(data);
    }

    decodeEnd(): string {
        using guard = this.decoder.value.lock();
        return guard.value.end();
    }
}

export class ServerResponseHandle implements ImplicitlyCopyable {
    private readonly response: NodeServerResponse;
    constructor(response: NodeServerResponse) { this.response = response; }
    native(): NodeServerResponse { return this.response; }
}

export class ClientRequestHandle implements ImplicitlyCopyable {
    private readonly request: NodeClientRequest;
    constructor(request: NodeClientRequest) { this.request = request; }
    native(): NodeClientRequest { return this.request; }
}

type RequestFields = {
    hostname: string,
    port: uint32,
    protocol: string | null,
    path: string | null,
    method: string | null,
    timeout: uint32 | null,
    setHost: boolean | null
};
export declare function observeRequest(source: NodeClientRequest, task: owned<Task<void>>, onFailure: owned<(error: Error) => void>): void;
export declare function observeServer(source: NodeServer, task: owned<Task<void>>, onFailure: owned<(error: Error) => void>): void;
export declare class NativeAgent implements ImplicitlyCopyable {
    destroy(): void;
}

export class AgentSlot {
    value: NativeAgent;
    constructor(value: NativeAgent) { this.value = value; }
}

export declare function globalAgentInstance(): NativeAgent;
export declare function methodsNative(): string[];
export declare function statusCodesNative(): HttpStatusCodeEntry[];

export declare function createServerNative(keepAliveTimeout: uint32 | null, headersTimeout: uint32 | null, requestTimeout: uint32 | null): NodeServer;
export declare function readServerFields(server: NodeServer): HttpServerFields;
export declare function serverAddressFields(server: NodeServer): AddressFields | null;
export declare function setServerKeepAliveTimeout(server: NodeServer, value: uint32): void;
export declare function setServerHeadersTimeout(server: NodeServer, value: uint32): void;
export declare function setServerRequestTimeout(server: NodeServer, value: uint32): void;
export declare function setServerTimeout(server: NodeServer, value: uint32): void;
export declare function setServerMaxHeadersCount(server: NodeServer, value: uint32): void;
export declare function setServerMaxRequestsPerSocket(server: NodeServer, value: uint32): void;
export declare function listenServer(server: NodeServer, port: uint32, host: string | null): Task<void>;
export declare function closeServer(server: NodeServer): Task<void>;
export declare function guardServer(server: NodeServer): void;
export declare function emitServerError(server: NodeServer, error: Error): void;

export declare function onRequest(server: NodeServer, sink: owned<(request: NodeIncomingMessage, response: NodeServerResponse) => void>): origins<() => void, sink>;
export declare function onCheckContinue(server: NodeServer, sink: owned<(request: NodeIncomingMessage, response: NodeServerResponse) => void>): origins<() => void, sink>;
export declare function onCheckExpectation(server: NodeServer, sink: owned<(request: NodeIncomingMessage, response: NodeServerResponse) => void>): origins<() => void, sink>;
export declare function onUpgrade(server: NodeServer, sink: owned<(request: NodeIncomingMessage, socket: NodeDuplex, head: owned<uint8[]>) => void>): origins<() => void, sink>;
export declare function onConnect(server: NodeServer, sink: owned<(request: NodeIncomingMessage, socket: NodeDuplex, head: owned<uint8[]>) => void>): origins<() => void, sink>;
export declare function onClientError(server: NodeServer, sink: owned<(error: Error, socket: NodeDuplex) => void>): origins<() => void, sink>;
export declare function onServerError(server: NodeServer, sink: owned<(error: Error) => void>): origins<() => void, sink>;
export declare function onListening(server: NodeServer, sink: owned<() => void>): origins<() => void, sink>;
export declare function onServerTimeout(server: NodeServer, sink: owned<(socket: NodeDuplex) => void>): origins<() => void, sink>;
export declare function onServerClose(server: NodeServer, sink: owned<() => void>): origins<() => void, sink>;

export declare function readIncomingFields(message: NodeIncomingMessage): HttpIncomingFields;
export declare function headerNames(message: NodeIncomingMessage, trailers: boolean): string[];
export declare function headerValues(message: NodeIncomingMessage, trailers: boolean, name: string): string[];
export declare function outgoing(message: NodeClientRequest): NodeOutgoingMessage;
export declare function outgoing(message: NodeServerResponse): NodeOutgoingMessage;
export declare function setOutgoingHeader(message: NodeOutgoingMessage, name: string, values: string[]): void;
export declare function appendOutgoingHeader(message: NodeOutgoingMessage, name: string, value: string): void;
export declare function removeOutgoingHeader(message: NodeOutgoingMessage, name: string): void;
export declare function outgoingHeaderValues(message: NodeOutgoingMessage, name: string): string[];
export declare function writeHead(response: NodeServerResponse, statusCode: uint32, names: string[], values: string[][]): void;
export declare function writeEarlyHints(response: NodeServerResponse, names: string[], values: string[][]): void;
export declare function addTrailers(message: NodeOutgoingMessage, names: string[], values: string[][]): void;
export declare function readOutgoingFields(message: NodeOutgoingMessage): HttpOutgoingFields;
export declare function responseStatusCode(response: NodeServerResponse): uint32;
export declare function setResponseStatusCode(response: NodeServerResponse, value: uint32): void;
export declare function guardResponse(response: NodeServerResponse): void;
export declare function destroyIncoming(message: NodeIncomingMessage): void;
export declare function finishFailedRequest(response: NodeServerResponse): void;
export declare function destroyResponse(response: NodeServerResponse): void;
declare function messageStream(message: NodeIncomingMessage): NativeStream;
export declare function finishedMessage(message: NodeIncomingMessage): Task<void>;
export declare function onMessageAborted(message: NodeIncomingMessage, sink: owned<() => void>): origins<() => void, sink>;
export declare function onMessageTimeout(message: NodeIncomingMessage, sink: owned<() => void>): origins<() => void, sink>;
export declare function onMessageError(message: NodeIncomingMessage, sink: owned<(error: Error) => void>): origins<() => void, sink>;
export declare function onMessageClose(message: NodeIncomingMessage, sink: owned<() => void>): origins<() => void, sink>;
export declare function onResponseFinish(response: NodeServerResponse, sink: owned<() => void>): origins<() => void, sink>;
export declare function onResponseTimeout(response: NodeServerResponse, sink: owned<() => void>): origins<() => void, sink>;
export declare function onResponseError(response: NodeServerResponse, sink: owned<(error: Error) => void>): origins<() => void, sink>;
export declare function onResponseClose(response: NodeServerResponse, sink: owned<() => void>): origins<() => void, sink>;

export declare function createRequestNative(
    fields: RequestFields,
    headerNames: string[],
    headerValues: string[][],
    agent: NativeAgent
): NodeClientRequest;
export declare function requestUrlNative(url: string, method: string | null): NodeClientRequest;
export declare function destroyRequest(request: NodeClientRequest): void;
export declare function abortRequest(request: NodeClientRequest): boolean;
export declare function emitRequestError(request: NodeClientRequest, error: Error): void;
export declare function onRequestResponse(request: NodeClientRequest, sink: owned<(response: NodeIncomingMessage) => void>): origins<() => void, sink>;
export declare function onRequestInformation(request: NodeClientRequest, sink: owned<(statusCode: uint32, names: string[], values: string[][]) => void>): origins<() => void, sink>;
export declare function onRequestUpgrade(request: NodeClientRequest, sink: owned<(response: NodeIncomingMessage, socket: NodeDuplex, head: owned<uint8[]>) => void>): origins<() => void, sink>;
export declare function onRequestTimeout(request: NodeClientRequest, sink: owned<() => void>): origins<() => void, sink>;
export declare function onRequestAbort(request: NodeClientRequest, sink: owned<() => void>): origins<() => void, sink>;
export declare function onRequestError(request: NodeClientRequest, sink: owned<(error: Error) => void>): origins<() => void, sink>;
export declare function onRequestClose(request: NodeClientRequest, sink: owned<() => void>): origins<() => void, sink>;

export declare function duplexStream(socket: NodeDuplex): NativeStream;
export declare function destroyDuplex(socket: NodeDuplex): void;
export declare function sendBytes(stream: NodeOutgoingMessage, data: owned<uint8[]>, end: boolean): Task<void>;
export declare function sendText(stream: NodeOutgoingMessage, data: string, end: boolean): Task<void>;
export declare function endOutgoing(stream: NodeOutgoingMessage): Task<void>;
export declare function finishedOutgoing(stream: NodeOutgoingMessage): Task<void>;
