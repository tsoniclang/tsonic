import { replace } from "common:ownership";
import { toUppercase } from "common:text";
import { Clone } from "lang:capabilities";
import { AsyncSequence } from "lang:sequences";
import type { AbortSignal } from "../abort";
import { ReadableStream } from "../streams";
import { URL } from "../url";
import { Blob, blobFromBytes } from "./blob";
import { BodyHold } from "./body";
import { FormData } from "./formdata";
import { FetchInput } from "./handles";
import { Headers, validateToken } from "./headers";
import type { RequestInit } from "./model";
import { parseForm } from "./multipart";
import {
    checkCache,
    checkCredentials,
    checkDuplex,
    checkMode,
    checkPriority,
    checkRedirect,
    checkReferrerPolicy,
    decodeUtf8,
    linkedSignal,
} from "./validation";

export class NativeRequest implements Clone {
    readonly body: BodyHold;
    readonly replayable: boolean;

    constructor(body: owned<BodyHold>, replayable: boolean) {
        this.body = move(body);
        this.replayable = replayable;
    }
}

function original(base: Request): NativeRequest {
    let input = new FetchInput<NativeRequest>();
    base.prepare(input);
    return input.get();
}

function methodName(text: string): string {
    validateToken(text);
    const name = text.toUppercase();
    if (name === "TRACE" || name === "CONNECT" || name === "TRACK") {
        throw new Error("ERR_INVALID_ARG_VALUE: Forbidden request method");
    }
    if (
        name === "GET" ||
        name === "PUT" ||
        name === "POST" ||
        name === "DELETE" ||
        name === "HEAD" ||
        name === "OPTIONS"
    ) {
        return name;
    }
    return text;
}

function address(text: string): string {
    if (!URL.canParse(text)) {
        throw new Error("ERR_INVALID_ARG_VALUE: Invalid request URL");
    }
    const url = new URL(text);
    if (url.username() !== "" || url.password() !== "") {
        throw new Error("ERR_INVALID_ARG_VALUE: Credentials in URL");
    }
    return url.href();
}

function referrerUrl(text: string): string {
    if (text === "") {
        return "";
    }
    if (!URL.canParse(text)) {
        throw new Error("ERR_INVALID_ARG_VALUE: Invalid request referrer");
    }
    return new URL(text).href();
}

function overrides(init: RequestInit): boolean {
    return (
        init.method !== null ||
        init.headers !== null ||
        init.body !== null ||
        init.redirect !== null ||
        init.mode !== null ||
        init.credentials !== null ||
        init.cache !== null ||
        init.integrity !== null ||
        init.keepalive !== null ||
        init.referrer !== null ||
        init.referrerPolicy !== null ||
        init.duplex !== null ||
        init.priority !== null
    );
}

function requestBody(
    base: Request | null,
    init: RequestInit | null,
    method: string,
    bytes: owned<uint8[] | null>,
): BodyHold {
    const get = method === "GET" || method === "HEAD";
    if (bytes !== null) {
        if (get) {
            throw new Error("ERR_INVALID_ARG_VALUE: A GET or HEAD cannot have a body");
        }
        return new BodyHold(ReadableStream.from(move(bytes)), "");
    }
    if (init === null || init.body === null) {
        if (base === null) {
            return new BodyHold();
        }
        if (base.bodyUsed()) {
            throw new Error("ERR_BODY_USED: The body is already in use");
        }
        const handle = original(base);
        if (get && handle.body.present) {
            throw new Error("ERR_INVALID_ARG_VALUE: A GET or HEAD cannot have a body");
        }
        const stream = handle.body.body();
        if (stream === null) {
            return new BodyHold();
        }
        return new BodyHold(move(stream), handle.body.type);
    }
    if (get) {
        throw new Error("ERR_INVALID_ARG_VALUE: A GET or HEAD cannot have a body");
    }
    if (is<string>(init.body)) {
        return new BodyHold(init.body);
    }
    if (is<uint8[]>(init.body)) {
        return new BodyHold(init.body);
    }
    if (is<FormData>(init.body)) {
        return new BodyHold(init.body);
    }
    if (is<Blob>(init.body)) {
        return new BodyHold(init.body);
    }
    if (init.keepalive ?? false) {
        throw new Error("ERR_INVALID_ARG_VALUE: A stream cannot be sent with keepalive");
    }
    return new BodyHold(init.body.clone());
}

function signalFor(base: Request | null, init: RequestInit | null): AbortSignal {
    if (init !== null && init.signal !== null) {
        return linkedSignal(init.signal);
    }
    if (base !== null) {
        return linkedSignal(base.signal);
    }
    return linkedSignal(null);
}

function fields(base: Request | null, init: RequestInit | null, body: BodyHold): Headers {
    let out: Headers;
    if (init !== null && init.headers !== null) {
        out = new Headers(init.headers);
    } else if (base !== null) {
        out = new Headers(base.headers);
    } else {
        out = new Headers();
    }
    if (body.type !== "" && !out.has("content-type")) {
        out.set("content-type", body.type);
    }
    return move(out);
}

export class RequestHead {
    readonly url: string;
    readonly method: string;
    readonly headers: Headers;
    readonly redirect: string;
    readonly mode: string;
    readonly credentials: string;
    readonly cache: string;
    readonly integrity: string;
    readonly keepalive: boolean;
    readonly destination: string;
    readonly referrer: string;
    readonly referrerPolicy: string;
    readonly signal: AbortSignal;
    readonly handle: NativeRequest;

    constructor(source: Request) {
        this.url = source.url;
        this.method = source.method;
        this.headers = source.headers.clone();
        this.redirect = source.redirect;
        this.mode = source.mode;
        this.credentials = source.credentials;
        this.cache = source.cache;
        this.integrity = source.integrity;
        this.keepalive = source.keepalive;
        this.destination = source.destination;
        this.referrer = source.referrer;
        this.referrerPolicy = source.referrerPolicy;
        this.signal = source.signal.clone();
        this.handle = original(source);
    }

    constructor(text: string, base: Request | null, init: RequestInit | null, bytes: owned<uint8[] | null>) {
        this.url = address(text);
        const method = init === null ? null : init.method;
        this.method = methodName(method ?? (base === null ? "GET" : base.method));
        const redirect = init === null ? null : checkRedirect(init.redirect);
        this.redirect = redirect ?? (base === null ? "follow" : base.redirect);
        const mode = init === null ? null : checkMode(init.mode);
        this.mode = mode ?? (base === null ? "cors" : base.mode);
        const credentials = init === null ? null : checkCredentials(init.credentials);
        this.credentials = credentials ?? (base === null ? "same-origin" : base.credentials);
        const cache = init === null ? null : checkCache(init.cache);
        this.cache = cache ?? (base === null ? "default" : base.cache);
        const integrity = init === null ? null : init.integrity;
        this.integrity = integrity ?? (base === null ? "" : base.integrity);
        const alive = init === null ? null : init.keepalive;
        this.keepalive = alive ?? (base === null ? false : base.keepalive);
        this.destination = "";
        if (base !== null && bytes === null && (init === null || !overrides(init))) {
            this.referrer = base.referrer;
            this.referrerPolicy = base.referrerPolicy;
        } else {
            this.referrer = init === null || init.referrer === null ? "about:client" : referrerUrl(init.referrer);
            this.referrerPolicy = init === null ? "" : (checkReferrerPolicy(init.referrerPolicy) ?? "");
        }
        if (init !== null) {
            checkDuplex(init.duplex);
            checkPriority(init.priority);
        }
        if (this.mode === "navigate" || (this.cache === "only-if-cached" && this.mode !== "same-origin")) {
            throw new Error("ERR_INVALID_ARG_VALUE: Incompatible request mode");
        }
        if (this.mode === "no-cors" && this.method !== "GET" && this.method !== "HEAD" && this.method !== "POST") {
            throw new Error("ERR_INVALID_ARG_VALUE: Incompatible request method");
        }
        this.signal = signalFor(base, init);
        const transferred = bytes !== null;
        const body = requestBody(base, init, this.method, move(bytes));
        this.headers = fields(base, init, body);
        let replayable = true;
        if (init !== null && init.body !== null) {
            replayable = !is<ReadableStream>(init.body);
        } else if (!transferred && base !== null) {
            replayable = original(base).replayable;
        }
        this.handle = new NativeRequest(move(body), replayable);
    }
}

export function prepare(text: string, base: Request | null, init: owned<RequestInit>): RequestHead {
    if (base !== null && base.bodyUsed()) {
        throw new Error("ERR_BODY_USED: The body is already in use");
    }
    let options = move(init);
    const body = replace(options.body, null);
    if (is<uint8[]>(body)) {
        return new RequestHead(text, base, options, move(body));
    }
    options.body = move(body);
    return new RequestHead(text, base, options, null);
}

export class Request implements Clone {
    private readonly handle: NativeRequest;
    readonly url: string;
    readonly method: string;
    readonly headers: Headers;
    readonly redirect: string;
    readonly mode: string;
    readonly credentials: string;
    readonly cache: string;
    readonly integrity: string;
    readonly keepalive: boolean;
    readonly destination: string;
    readonly referrer: string;
    readonly referrerPolicy: string;
    readonly signal: AbortSignal;

    constructor(input: string) {
        const head = new RequestHead(input, null, null, null);
        this.url = head.url;
        this.method = head.method;
        this.headers = head.headers.clone();
        this.redirect = head.redirect;
        this.mode = head.mode;
        this.credentials = head.credentials;
        this.cache = head.cache;
        this.integrity = head.integrity;
        this.keepalive = head.keepalive;
        this.destination = head.destination;
        this.referrer = head.referrer;
        this.referrerPolicy = head.referrerPolicy;
        this.signal = head.signal.clone();
        this.handle = head.handle.clone();
    }
    constructor(input: string, init: RequestInit) {
        const head = new RequestHead(input, null, init, null);
        this.url = head.url;
        this.method = head.method;
        this.headers = head.headers.clone();
        this.redirect = head.redirect;
        this.mode = head.mode;
        this.credentials = head.credentials;
        this.cache = head.cache;
        this.integrity = head.integrity;
        this.keepalive = head.keepalive;
        this.destination = head.destination;
        this.referrer = head.referrer;
        this.referrerPolicy = head.referrerPolicy;
        this.signal = head.signal.clone();
        this.handle = head.handle.clone();
    }
    constructor(input: URL) {
        const head = new RequestHead(input.href(), null, null, null);
        this.url = head.url;
        this.method = head.method;
        this.headers = head.headers.clone();
        this.redirect = head.redirect;
        this.mode = head.mode;
        this.credentials = head.credentials;
        this.cache = head.cache;
        this.integrity = head.integrity;
        this.keepalive = head.keepalive;
        this.destination = head.destination;
        this.referrer = head.referrer;
        this.referrerPolicy = head.referrerPolicy;
        this.signal = head.signal.clone();
        this.handle = head.handle.clone();
    }
    constructor(input: URL, init: RequestInit) {
        const head = new RequestHead(input.href(), null, init, null);
        this.url = head.url;
        this.method = head.method;
        this.headers = head.headers.clone();
        this.redirect = head.redirect;
        this.mode = head.mode;
        this.credentials = head.credentials;
        this.cache = head.cache;
        this.integrity = head.integrity;
        this.keepalive = head.keepalive;
        this.destination = head.destination;
        this.referrer = head.referrer;
        this.referrerPolicy = head.referrerPolicy;
        this.signal = head.signal.clone();
        this.handle = head.handle.clone();
    }
    constructor(input: Request) {
        const head = new RequestHead(input.url, input, null, null);
        this.url = head.url;
        this.method = head.method;
        this.headers = head.headers.clone();
        this.redirect = head.redirect;
        this.mode = head.mode;
        this.credentials = head.credentials;
        this.cache = head.cache;
        this.integrity = head.integrity;
        this.keepalive = head.keepalive;
        this.destination = head.destination;
        this.referrer = head.referrer;
        this.referrerPolicy = head.referrerPolicy;
        this.signal = head.signal.clone();
        this.handle = head.handle.clone();
    }
    constructor(input: Request, init: RequestInit) {
        const head = new RequestHead(input.url, input, init, null);
        this.url = head.url;
        this.method = head.method;
        this.headers = head.headers.clone();
        this.redirect = head.redirect;
        this.mode = head.mode;
        this.credentials = head.credentials;
        this.cache = head.cache;
        this.integrity = head.integrity;
        this.keepalive = head.keepalive;
        this.destination = head.destination;
        this.referrer = head.referrer;
        this.referrerPolicy = head.referrerPolicy;
        this.signal = head.signal.clone();
        this.handle = head.handle.clone();
    }

    private constructor(source: Request, body: owned<BodyHold>) {
        this.url = source.url;
        this.method = source.method;
        this.headers = new Headers(source.headers);
        this.redirect = source.redirect;
        this.mode = source.mode;
        this.credentials = source.credentials;
        this.cache = source.cache;
        this.integrity = source.integrity;
        this.keepalive = source.keepalive;
        this.destination = source.destination;
        this.referrer = source.referrer;
        this.referrerPolicy = source.referrerPolicy;
        this.signal = linkedSignal(source.signal);
        this.handle = new NativeRequest(move(body), source.handle.replayable);
    }

    prepare(target: mut<FetchInput<NativeRequest>>): void {
        target.value = this.handle.clone();
    }
    bodyUsed(): boolean {
        return this.handle.body.used();
    }
    body(this: mut<Request>): ReadableStream | null {
        return this.handle.body.body();
    }
    values(this: mut<Request>): AsyncSequence<uint8[]> | null {
        return this.handle.body.values();
    }
    async bytes(this: mut<Request>): Task<uint8[]> {
        return await this.handle.body.bytes();
    }
    async text(this: mut<Request>): Task<string> {
        return decodeUtf8(await this.handle.body.bytes());
    }
    async blob(this: mut<Request>): Task<Blob> {
        const type = this.headers.get("content-type") ?? "";
        return blobFromBytes(await this.handle.body.bytes(), type);
    }

    async formData(this: mut<Request>): Task<FormData> {
        const type = this.headers.get("content-type") ?? "";
        return parseForm(await this.handle.body.bytes(), type);
    }

    clone(this: mut<Request>): Request {
        return new Request(this, this.handle.body.clone());
    }
}
