import { replace } from "common:ownership";
import { Rc } from "common:rc";
import { drop } from "lang:classes";
import { AsyncSequence } from "lang:sequences";
import { decode, verified } from "./content";
import { AbortSignal } from "../abort";
import { EventSubscription } from "../events";
import { Connection } from "common:network/connection";
import { Body, Header, Request as Message, request } from "../network/http";
import { ReadableStream } from "../streams";
import type { StreamLifetime } from "../streams/read";
import { reportError } from "../subscriptions/report";
import { URL } from "../url";
import { Endpoint, requirePlain } from "../url/endpoint";
import { BodyHold } from "./body";
import { dataResponse } from "./data";
import { Headers } from "./headers";
import { RequestHead } from "./request";
import { checkout, store } from "./pool";
import { NativeResponse, Response } from "./response";

class Lifetime implements StreamLifetime {
    readonly connection: Connection;
    readonly subscription: EventSubscription;

    constructor(connection: Connection, signal: AbortSignal) {
        this.connection = connection.clone();
        const close = connection.clone();
        let active = signal.clone();
        this.subscription = active.onAbort(
            move((): void => {
                close.abort();
            }),
        );
    }

    finish(): void {
        let link = this.subscription.clone();
        link.close();
        this.connection.abort();
    }

    @drop
    release(this: mut<Lifetime>): void {
        try {
            this.finish();
        } catch (error) {
            reportError(move(error));
        }
    }
}

async function* chunks(
    body: owned<Body>,
    signal: owned<AbortSignal>,
    connection: owned<Connection>,
    key: owned<string>,
): AsyncSequence<uint8[]> {
    try {
        while (true) {
            signal.throwIfAborted();
            const part = await body.read();
            signal.throwIfAborted();
            if (part === null) {
                if (body.reusable()) {
                    store(key, connection);
                }
                return;
            }
            yield move(part);
        }
    } catch (error) {
        signal.throwIfAborted();
        throw move(error);
    }
}

function outgoing(url: URL, headers: Headers, size: uint32 | null): Header[] {
    let out: Header[] = [];
    for (const field of headers.entries()) {
        out.push(new Header(field.name, field.value));
    }
    if (!headers.has("host")) {
        out.push(new Header("host", url.host()));
    }
    if (!headers.has("accept")) {
        out.push(new Header("accept", "*/*"));
    }
    if (!headers.has("accept-encoding")) {
        out.push(new Header("accept-encoding", "gzip, deflate"));
    }
    if (size !== null && !headers.has("content-length")) {
        out.push(new Header("content-length", `${size}`));
    }
    return move(out);
}

async function* payload(bytes: owned<Rc<uint8[]>>): AsyncSequence<uint8[]> {
    let offset: uint32 = 0;
    while (offset < bytes.value.len()) {
        const end = bytes.value.len() - offset > 65536 ? offset + 65536 : bytes.value.len();
        yield [...bytes.value.slice(offset, end)];
        offset = end;
    }
}

function idempotent(method: string): boolean {
    return method === "GET" || method === "HEAD" || method === "OPTIONS" || method === "PUT" || method === "DELETE";
}

function redirect(status: uint32): boolean {
    return status === 301 || status === 302 || status === 303 || status === 307 || status === 308;
}

function clearBody(headers: mut<Headers>): void {
    headers.delete("content-length");
    headers.delete("content-encoding");
    headers.delete("content-language");
    headers.delete("content-location");
    headers.delete("content-type");
}

function changeOrigin(headers: mut<Headers>): void {
    headers.delete("host");
    headers.delete("authorization");
    headers.delete("proxy-authorization");
    headers.delete("cookie");
}

class Route {
    url: URL;
    method: string;
    headers: Headers;
    redirects: uint32;
    saved: Rc<uint8[]> | null;

    constructor(input: RequestHead, address: owned<URL>, saved: owned<uint8[] | null>) {
        this.url = move(address);
        this.method = input.method;
        this.headers = new Headers(input.headers);
        this.redirects = 0;
        this.saved = saved === null ? null : new Rc<uint8[]>(move(saved));
    }

    message(target: string, source: owned<AsyncSequence<uint8[]> | null>): Message {
        const saved = this.saved.clone();
        if (saved === null) {
            return new Message(this.method, target, outgoing(this.url, this.headers, null), move(source));
        }
        const headers = outgoing(this.url, this.headers, saved.value.len());
        return new Message(this.method, target, move(headers), payload(move(saved)));
    }

    follow(this: mut<Route>, input: RequestHead, replayable: boolean, status: uint32, fields: Headers): boolean {
        if (!redirect(status) || input.redirect === "manual") {
            return false;
        }
        if (input.redirect === "error") {
            throw new Error("fetch failed");
        }
        const location = fields.get("location");
        if (location === null) {
            return false;
        }
        if (this.redirects === 20) {
            throw new Error("fetch failed");
        }
        this.redirects += 1;
        let next = new URL(location, this.url.href());
        next.setHash("");
        if (next.username() !== "" || next.password() !== "") {
            throw new Error("fetch failed");
        }
        requirePlain(next.protocol());
        if (next.origin() !== this.url.origin()) {
            changeOrigin(this.headers);
        }
        if (
            ((status === 301 || status === 302) && this.method === "POST") ||
            (status === 303 && this.method !== "GET" && this.method !== "HEAD")
        ) {
            this.method = "GET";
            clearBody(this.headers);
            this.saved = null;
        } else if (!replayable && this.method === input.method) {
            throw new Error("fetch failed");
        }
        this.url = move(next);
        return true;
    }
}

async function exchange(input: owned<RequestHead>, address: owned<URL>): Task<Response> {
    let saved: uint8[] | null = null;
    let stream: AsyncSequence<uint8[]> | null = null;
    if (input.handle.body.present) {
        if (input.handle.replayable) {
            saved = await input.handle.body.bytes();
        } else {
            stream = input.handle.body.values();
        }
    }
    let route = new Route(input, move(address), move(saved));
    let retry = false;
    while (true) {
        input.signal.throwIfAborted();
        const scheme = route.url.protocol();
        if (scheme !== "http:") {
            throw new Error("fetch failed");
        }
        const endpoint = new Endpoint(route.url);
        const key = route.url.origin();
        const available = retry ? null : checkout(key);
        const reused = available !== null;
        const connection = move(available) ?? new Connection();
        const lifetime = new Lifetime(connection, input.signal);
        const canRetry = reused && stream === null && idempotent(route.method);
        const message = route.message(endpoint.target, replace(stream, null));
        try {
            if (!reused) {
                await connection.connect(endpoint.hostname, endpoint.port);
            }
            const result = await request(connection, move(message));
            const { status, reason, headers, body } = move(result);
            input.signal.throwIfAborted();
            if (status === 101) {
                throw new Error("fetch failed");
            }
            let fields = new Headers();
            for (const line of headers) {
                fields.append(line.name, line.value);
            }
            if (route.follow(input, input.handle.replayable, status, fields)) {
                retry = false;
                continue;
            }
            const head = new NativeResponse(int32(status), reason, move(fields), {
                type: "basic",
                url: route.url.href(),
                redirected: route.redirects > 0,
            });
            if (route.method === "HEAD" || status === 204 || status === 205 || status === 304) {
                if (body.reusable()) {
                    store(key, connection);
                }
                return new Response(head, new BodyHold());
            }
            const source = chunks(move(body), input.signal.clone(), connection.clone(), key);
            const decoded = decode(move(source), head.headers.get("content-encoding"));
            const reader = new ReadableStream(move(decoded), move(lifetime));
            return new Response(head, new BodyHold(move(reader), ""));
        } catch (error) {
            input.signal.throwIfAborted();
            if (!canRetry || connection.bytesRead() !== 0) {
                throw move(error);
            }
            retry = true;
        }
    }
}

export async function send(input: owned<RequestHead>): Task<Response> {
    if (input.handle.body.used()) {
        throw new Error("ERR_BODY_USED: The body is already in use");
    }
    input.signal.throwIfAborted();
    let url = new URL(input.url);
    url.setHash("");
    const metadata = input.integrity;
    if (url.protocol() === "data:") {
        input.handle.body.body();
        return await verified(dataResponse(url, input.signal), metadata);
    }
    requirePlain(url.protocol());
    const answer = await exchange(move(input), move(url));
    return await verified(move(answer), metadata);
}
