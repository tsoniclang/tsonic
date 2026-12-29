import { Rc } from "common:rc";
import { find, fromBytes, isEmpty, startsWith, toBytes, toLowercase } from "common:text";
import { EventSubscription } from "../events";
import { dispatch } from "../events/transport";
import type { WritableSink, StreamCompletion } from "../stream/contracts";
import type { Duplex } from "../stream";
import { checkPort } from "../net/addresses";
import { token } from "common:network/token";
import { URL } from "js:url";
import { Endpoint, requirePlain } from "../url/endpoint";
import { RequestOptions } from "./options";
import { Manager, defaultManager } from "common:network/agent";
import { Destination, Lease } from "./agent";
import { Headers, validateHeaderNameStrict } from "./headers";
import { AgentSlot, Exchange, finished, setIdle } from "./handles";
import { IncomingMessage } from "./incoming";
import { ClientRequestHandle, response } from "./request";
import { Writer, flush, write } from "./outgoing";

export class ClientRequest implements WritableSink, StreamCompletion {
    private readonly handle: ClientRequestHandle;

    constructor(handle: owned<ClientRequestHandle>) {
        this.handle = move(handle);
    }
    setNoDelay(noDelay: boolean): void {
        this.handle.lease().value.delay(noDelay);
    }
    setSocketKeepAlive(enable: boolean, initialDelay: uint32): void {
        this.handle.lease().value.keepAlive(enable, initialDelay);
    }

    abort(): void {
        this.handle.request.value.abort();
    }
    close(): void {
        this.handle.request.value.releaseReply();
        this.handle.writer.value.exchange.value.end(false, false);
    }
    response(): Task<IncomingMessage> {
        return response(this.handle.request.clone());
    }

    onResponse(handler: owned<(response: owned<IncomingMessage>) => Task<void>>): origins<EventSubscription, handler> {
        return this.handle.request.value.respond(move(handler));
    }
    onInformation(
        handler: owned<(statusCode: uint32, headers: owned<Headers>) => void>,
    ): origins<EventSubscription, handler> {
        return this.handle.request.value.information.add(move(handler));
    }
    onUpgrade(
        handler: owned<(response: owned<IncomingMessage>, socket: owned<Duplex>, head: owned<uint8[]>) => Task<void>>,
    ): origins<EventSubscription, handler> {
        return this.handle.request.value.upgrades.add(move(handler));
    }
    onTimeout(handler: owned<() => Task<void>>): origins<EventSubscription, handler> {
        return this.handle.request.value.timeouts.add(move(handler));
    }
    onAbort(handler: owned<() => void>): origins<EventSubscription, handler> {
        return this.handle.request.value.aborted.add(move(handler));
    }

    setHeader(name: string, value: string): void {
        this.handle.writer.value.set(name, value);
    }
    setHeaderValues(name: string, values: string[]): void {
        this.handle.writer.value.setValues(name, values);
    }
    appendHeader(name: string, value: string): void {
        this.handle.writer.value.append(name, value);
    }
    getHeader(name: string): string | null {
        return this.handle.writer.value.first(name);
    }
    getHeaderValues(name: string): string[] {
        return this.handle.writer.value.values(name);
    }
    removeHeader(name: string): void {
        this.handle.writer.value.remove(name);
    }
    flushHeaders(): void {
        flush(this.handle.writer);
    }
    addTrailers(headers: Headers): void {
        this.handle.writer.value.trailers(headers);
    }

    write(data: owned<uint8[]>): Task<void> {
        return write(this.handle.writer.clone(), move(data), false);
    }
    write(data: string): Task<void> {
        return write(this.handle.writer.clone(), data.toBytes(), false);
    }
    end(): Task<void> {
        return write(this.handle.writer.clone(), [], true);
    }
    end(data: string): Task<void> {
        return write(this.handle.writer.clone(), data.toBytes(), true);
    }
    end(data: owned<uint8[]>): Task<void> {
        return write(this.handle.writer.clone(), move(data), true);
    }

    setTimeout(milliseconds: uint32): void {
        setIdle(this.handle.writer.value.exchange, milliseconds);
    }

    onError(handler: owned<(error: Error) => void>): origins<EventSubscription, handler> {
        return this.handle.writer.value.exchange.value.errors.active().add(move(handler));
    }
    onClose(handler: owned<() => void>): origins<EventSubscription, handler> {
        return this.handle.writer.value.exchange.value.close.active().add(move(handler));
    }

    finished(): Task<void> {
        return finished(this.handle.writer.value.exchange.clone());
    }
}

function methodName(method: string): string {
    if (method.isEmpty()) {
        return "GET";
    }
    let bytes: uint8[] = [];
    for (const c of method) {
        if (!token(c.code)) {
            throw new Error("ERR_INVALID_HTTP_TOKEN: Invalid HTTP method");
        }
        bytes.push(uint8(c.code >= 97 && c.code <= 122 ? c.code - 32 : c.code));
    }
    return fromBytes(bytes) ?? "";
}

function hostHeader(remote: Destination): string {
    let host = remote.host;
    if (host.find(":") !== null && !host.startsWith("[")) {
        host = "[" + host + "]";
    }
    if (remote.port === uint16(80)) {
        return host;
    }
    return `${host}:${remote.port}`;
}

export class Message {
    readonly method: string | null;
    readonly path: string | null;
    readonly timeout: uint32 | null;
    readonly setHost: boolean | null;

    constructor(method: string | null, path: string | null, timeout: uint32 | null, setHost: boolean | null) {
        this.method = method;
        this.path = path;
        this.timeout = timeout;
        this.setHost = setHost;
    }
}

export function build(
    options: Message,
    supplied: Headers | null,
    pool: owned<Rc<Manager>>,
    peer: owned<Destination>,
): ClientRequest {
    const method = methodName(options.method ?? "GET");
    const path = options.path ?? "/";
    for (const c of path) {
        if (c.code <= 32 || c.code > 255) {
            throw new Error("ERR_UNESCAPED_CHARACTERS: Request path contains unescaped characters");
        }
    }
    let headers = new Headers();
    if (supplied !== null) {
        for (const name of supplied.names()) {
            validateHeaderNameStrict(name);
            headers.setValues(name, supplied.getValues(name));
        }
    }
    if ((options.setHost ?? true) && !headers.has("Host")) {
        headers.set("Host", hostHeader(peer));
    }
    if (!pool.value.keep && pool.value.limit === 4294967295 && !headers.has("Connection")) {
        headers.set("Connection", "close");
    }
    const lease = new Rc<Lease>(new Lease(move(pool), move(peer)));
    const state = new Rc<Exchange>(new Exchange(move(lease), null));
    const writer = new Rc<Writer>(new Writer(state.clone(), method, path.isEmpty() ? "/" : path, move(headers), null));
    const client = new ClientRequest(new ClientRequestHandle(move(writer)));
    if (options.timeout !== null) {
        client.setTimeout(options.timeout);
    }
    return move(client);
}

function buildRequest(options: RequestOptions, forceGet: boolean): ClientRequest {
    if (options.protocol !== null) {
        requirePlain(options.protocol.toLowercase());
    }
    if (options.protocol !== null && options.protocol !== "http:") {
        throw new Error("ERR_INVALID_PROTOCOL: Expected http:");
    }
    checkPort(options.port);
    let slot = new AgentSlot(defaultManager());
    if (options.agent !== null) {
        options.agent.select(slot);
    }
    const host = options.hostname.isEmpty() ? "localhost" : options.hostname;
    const peer = new Destination(host, uint16(options.port));
    const message = new Message(forceGet ? "GET" : options.method, options.path, options.timeout, options.setHost);
    return build(message, options.headers, slot.value.clone(), move(peer));
}

function endpoint(text: string): Endpoint {
    const url = new URL(text);
    requirePlain(url.protocol());
    if (url.protocol() !== "http:") {
        throw new Error("ERR_INVALID_PROTOCOL: Incorrect request protocol");
    }
    return new Endpoint(url);
}

function buildUrlRequest(url: string, method: string | null): ClientRequest {
    const location = endpoint(url);
    let options = new RequestOptions(location.hostname, uint32(location.port));
    options.path = location.target;
    return buildRequest(options, (method ?? "") === "GET");
}

export function startGetEnd(client: ClientRequest): void {
    dispatch(
        client.end(),
        move((error: Error): void => {}),
    );
}

export function request(
    options: RequestOptions,
    callback: owned<(response: owned<IncomingMessage>) => Task<void>>,
): ClientRequest {
    const client = buildRequest(options, false);
    client.onResponse(move(callback));
    return move(client);
}
export function request(options: RequestOptions): ClientRequest {
    return buildRequest(options, false);
}
export function request(url: string, callback: owned<(response: owned<IncomingMessage>) => Task<void>>): ClientRequest {
    const client = buildUrlRequest(url, null);
    client.onResponse(move(callback));
    return move(client);
}
export function request(url: string): ClientRequest {
    return buildUrlRequest(url, null);
}

export function get(
    options: RequestOptions,
    callback: owned<(response: owned<IncomingMessage>) => Task<void>>,
): ClientRequest {
    const client = buildRequest(options, true);
    client.onResponse(move(callback));
    startGetEnd(client);
    return move(client);
}
export function get(options: RequestOptions): ClientRequest {
    const client = buildRequest(options, true);
    startGetEnd(client);
    return move(client);
}
export function get(url: string, callback: owned<(response: owned<IncomingMessage>) => Task<void>>): ClientRequest {
    const client = buildUrlRequest(url, "GET");
    client.onResponse(move(callback));
    startGetEnd(client);
    return move(client);
}
export function get(url: string): ClientRequest {
    const client = buildUrlRequest(url, "GET");
    startGetEnd(client);
    return move(client);
}
