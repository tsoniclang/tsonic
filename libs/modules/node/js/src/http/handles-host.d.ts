import type { ListenerGroup } from "../events/transport-host.js";
import type {
    ClientRequest as NodeClientRequest,
    IncomingMessage as NodeIncomingMessage,
    OutgoingMessage as NodeOutgoingMessage,
    Server as NodeServer,
    ServerResponse as NodeServerResponse,
} from "../../node-types/http.js";
import type { Duplex as NodeDuplex } from "../../node-types/stream.js";
import type { NativeStream } from "../stream/native-host.js";

export interface HostHttpStatusCodeEntry {
    code: number;
    message: string;
}

export interface HostHttpServerFields {
    keepAliveTimeout: number;
    headersTimeout: number;
    requestTimeout: number;
    timeout: number;
    maxHeadersCount: number;
    maxRequestsPerSocket: number;
}

export interface HostAddressFields {
    address: string;
    family: string;
    port: number;
}

export interface HostHttpIncomingFields {
    method: string | null;
    url: string | null;
    statusCode: number | null;
    statusMessage: string | null;
    httpVersion: string;
    complete: boolean;
    aborted: boolean;
}

export interface HostHttpOutgoingFields {
    headersSent: boolean;
    writableEnded: boolean;
}

export interface HostRequestFields {
    hostname: string;
    port: number;
    protocol: string | null;
    path: string | null;
    method: string | null;
    timeout: number | null;
    setHost: boolean | null;
}

export declare class ServerHandle {
    holdListeners(): ListenerGroup;
    constructor(server: NodeServer);
    native(): NodeServer;
    isOpen(): boolean;
    wasClosed(): boolean;
}
export declare class NativeAgent {
    private constructor();
    destroy(): void;
}
export declare function observeRequest(
    source: NodeClientRequest,
    task: Promise<void>,
    onFailure: (error: Error) => void,
): void;
export declare function observeServer(source: NodeServer, task: Promise<void>, onFailure: (error: Error) => void): void;
export declare const globalAgentInstance: NativeAgent;
export declare function methodsNative(): string[];
export declare function statusCodesNative(): HostHttpStatusCodeEntry[];
export declare function createServerNative(
    keepAliveTimeout: number | null,
    headersTimeout: number | null,
    requestTimeout: number | null,
): NodeServer;
export declare function readServerFields(server: NodeServer): HostHttpServerFields;
export declare function serverAddressFields(server: NodeServer): HostAddressFields | null;
export declare function setServerKeepAliveTimeout(server: NodeServer, value: number): void;
export declare function setServerHeadersTimeout(server: NodeServer, value: number): void;
export declare function setServerRequestTimeout(server: NodeServer, value: number): void;
export declare function setServerTimeout(server: NodeServer, value: number): void;
export declare function setServerMaxHeadersCount(server: NodeServer, value: number): void;
export declare function setServerMaxRequestsPerSocket(server: NodeServer, value: number): void;
export declare function listenServer(server: NodeServer, port: number, host: string | null): Promise<void>;
export declare function closeServer(server: NodeServer): Promise<void>;
export declare function guardServer(server: NodeServer): void;
export declare function emitServerError(server: NodeServer, error: Error): void;
export declare function onRequest(
    server: NodeServer,
    sink: (request: NodeIncomingMessage, response: NodeServerResponse) => void,
): () => void;
export declare function onCheckContinue(
    server: NodeServer,
    sink: (request: NodeIncomingMessage, response: NodeServerResponse) => void,
): () => void;
export declare function onCheckExpectation(
    server: NodeServer,
    sink: (request: NodeIncomingMessage, response: NodeServerResponse) => void,
): () => void;
export declare function onUpgrade(
    server: NodeServer,
    sink: (request: NodeIncomingMessage, socket: NodeDuplex, head: Uint8Array) => void,
): () => void;
export declare function onConnect(
    server: NodeServer,
    sink: (request: NodeIncomingMessage, socket: NodeDuplex, head: Uint8Array) => void,
): () => void;
export declare function onClientError(server: NodeServer, sink: (error: Error, socket: NodeDuplex) => void): () => void;
export declare function onServerError(server: NodeServer, sink: (error: Error) => void): () => void;
export declare function onListening(server: NodeServer, sink: () => void): () => void;
export declare function onServerTimeout(server: NodeServer, sink: (socket: NodeDuplex) => void): () => void;
export declare function onServerClose(server: NodeServer, sink: () => void): () => void;
export declare function readIncomingFields(message: NodeIncomingMessage): HostHttpIncomingFields;
export declare function headerNames(message: NodeIncomingMessage, trailers: boolean): string[];
export declare function headerValues(message: NodeIncomingMessage, trailers: boolean, name: string): string[];
export declare function outgoingRequest(message: NodeClientRequest): NodeOutgoingMessage;
export declare function outgoingResponse(message: NodeServerResponse): NodeOutgoingMessage;
export declare function setOutgoingHeader(message: NodeOutgoingMessage, name: string, values: string[]): void;
export declare function appendOutgoingHeader(message: NodeOutgoingMessage, name: string, value: string): void;
export declare function removeOutgoingHeader(message: NodeOutgoingMessage, name: string): void;
export declare function outgoingHeaderValues(message: NodeOutgoingMessage, name: string): string[];
export declare function writeHead(
    response: NodeServerResponse,
    statusCode: number,
    names: string[],
    values: string[][],
): void;
export declare function writeEarlyHints(response: NodeServerResponse, names: string[], values: string[][]): void;
export declare function addTrailers(message: NodeOutgoingMessage, names: string[], values: string[][]): void;
export declare function readOutgoingFields(message: NodeOutgoingMessage): HostHttpOutgoingFields;
export declare function responseStatusCode(response: NodeServerResponse): number;
export declare function setResponseStatusCode(response: NodeServerResponse, value: number): void;
export declare function guardResponse(response: NodeServerResponse): void;
export declare function destroyIncoming(message: NodeIncomingMessage): void;
export declare function finishFailedRequest(response: NodeServerResponse): void;
export declare function destroyResponse(response: NodeServerResponse): void;
export declare function messageStream(message: NodeIncomingMessage): NativeStream;
export declare function finishedMessage(message: NodeIncomingMessage): Promise<void>;
export declare function onMessageAborted(message: NodeIncomingMessage, sink: () => void): () => void;
export declare function onMessageTimeout(message: NodeIncomingMessage, sink: () => void): () => void;
export declare function onMessageError(message: NodeIncomingMessage, sink: (error: Error) => void): () => void;
export declare function onMessageClose(message: NodeIncomingMessage, sink: () => void): () => void;
export declare function onResponseFinish(response: NodeServerResponse, sink: () => void): () => void;
export declare function onResponseTimeout(response: NodeServerResponse, sink: () => void): () => void;
export declare function onResponseError(response: NodeServerResponse, sink: (error: Error) => void): () => void;
export declare function onResponseClose(response: NodeServerResponse, sink: () => void): () => void;
export declare function createRequestNative(
    fields: HostRequestFields,
    headerNames: string[],
    headerValues: string[][],
    agent: NativeAgent,
): NodeClientRequest;
export declare function requestUrlNative(url: string, method: string | null): NodeClientRequest;
export declare function destroyRequest(request: NodeClientRequest): void;
export declare function abortRequest(request: NodeClientRequest): boolean;
export declare function emitRequestError(request: NodeClientRequest, error: Error): void;
export declare function onRequestResponse(
    request: NodeClientRequest,
    sink: (response: NodeIncomingMessage) => void,
): () => void;
export declare function onRequestInformation(
    request: NodeClientRequest,
    sink: (statusCode: number, names: string[], values: string[][]) => void,
): () => void;
export declare function onRequestUpgrade(
    request: NodeClientRequest,
    sink: (response: NodeIncomingMessage, socket: NodeDuplex, head: Uint8Array) => void,
): () => void;
export declare function onRequestTimeout(request: NodeClientRequest, sink: () => void): () => void;
export declare function onRequestAbort(request: NodeClientRequest, sink: () => void): () => void;
export declare function onRequestError(request: NodeClientRequest, sink: (error: Error) => void): () => void;
export declare function onRequestClose(request: NodeClientRequest, sink: () => void): () => void;
export declare function duplexStream(socket: NodeDuplex): NativeStream;
export declare function destroyDuplex(socket: NodeDuplex): void;
export declare function sendBytes(stream: NodeOutgoingMessage, data: Uint8Array, end: boolean): Promise<void>;
export declare function sendText(stream: NodeOutgoingMessage, data: string, end: boolean): Promise<void>;
export declare function endOutgoing(stream: NodeOutgoingMessage): Promise<void>;
export declare function finishedOutgoing(stream: NodeOutgoingMessage): Promise<void>;
