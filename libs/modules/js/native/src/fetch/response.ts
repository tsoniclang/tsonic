import { AsyncSequence } from "lang:sequences";
import { ReadableStream } from "../streams";
import { URL } from "../url";
import { Blob, blobFromBytes } from "./blob";
import { BodyHold } from "./body";
import { FormData } from "./formdata";
import { Headers, validateLine } from "./headers";
import { ResponseInit } from "./model";
import { parseForm } from "./multipart";
import { decodeUtf8 } from "./validation";

type ResponseSource = { type: string; url: string; redirected: boolean };

export class NativeResponse {
    readonly status: int32;
    readonly statusText: string;
    readonly ok: boolean;
    readonly headers: Headers;
    readonly url: string;
    readonly redirected: boolean;
    readonly type: string;

    constructor(status: int32, statusText: string, headers: owned<Headers>, source: ResponseSource) {
        this.status = status;
        this.statusText = statusText;
        this.ok = status >= 200 && status < 300;
        this.headers = move(headers);
        this.url = source.url;
        this.redirected = source.redirected;
        this.type = source.type;
    }

    constructor(source: Response) {
        this.status = source.status;
        this.statusText = source.statusText;
        this.ok = source.ok;
        this.headers = new Headers(source.headers);
        this.url = source.url;
        this.redirected = source.redirected;
        this.type = source.type;
    }
}

function responseHead(holder: BodyHold, init: ResponseInit | null): NativeResponse {
    const status = init === null ? 200 : (init.status ?? 200);
    if (status < 200 || status > 599) {
        throw new Error("ERR_INVALID_ARG_VALUE: Invalid response status");
    }
    if (holder.present && (status === 204 || status === 205 || status === 304)) {
        throw new Error("ERR_INVALID_ARG_VALUE: This status cannot have a body");
    }
    const message = init === null ? "" : (init.statusText ?? "");
    validateLine(message);
    let headers = init !== null && init.headers !== null ? new Headers(init.headers) : new Headers();
    if (holder.type !== "" && !headers.has("content-type")) {
        headers.set("content-type", holder.type);
    }
    return new NativeResponse(status, message, move(headers), { type: "default", url: "", redirected: false });
}

export class Response {
    private readonly hold: BodyHold;
    readonly status: int32;
    readonly statusText: string;
    readonly ok: boolean;
    readonly headers: Headers;
    readonly url: string;
    readonly redirected: boolean;
    readonly type: string;

    constructor() {
        const holder = new BodyHold();
        const head = responseHead(holder, null);
        this.status = head.status;
        this.statusText = head.statusText;
        this.ok = head.ok;
        this.headers = head.headers.clone();
        this.url = head.url;
        this.redirected = head.redirected;
        this.type = head.type;
        this.hold = move(holder);
    }
    constructor(body: Slice<uint8>) {
        const holder = new BodyHold(body);
        const head = responseHead(holder, null);
        this.status = head.status;
        this.statusText = head.statusText;
        this.ok = head.ok;
        this.headers = head.headers.clone();
        this.url = head.url;
        this.redirected = head.redirected;
        this.type = head.type;
        this.hold = move(holder);
    }
    constructor(body: Slice<uint8>, init: ResponseInit) {
        const holder = new BodyHold(body);
        const head = responseHead(holder, init);
        this.status = head.status;
        this.statusText = head.statusText;
        this.ok = head.ok;
        this.headers = head.headers.clone();
        this.url = head.url;
        this.redirected = head.redirected;
        this.type = head.type;
        this.hold = move(holder);
    }
    constructor(body: string) {
        const holder = new BodyHold(body);
        const head = responseHead(holder, null);
        this.status = head.status;
        this.statusText = head.statusText;
        this.ok = head.ok;
        this.headers = head.headers.clone();
        this.url = head.url;
        this.redirected = head.redirected;
        this.type = head.type;
        this.hold = move(holder);
    }
    constructor(body: string, init: ResponseInit) {
        const holder = new BodyHold(body);
        const head = responseHead(holder, init);
        this.status = head.status;
        this.statusText = head.statusText;
        this.ok = head.ok;
        this.headers = head.headers.clone();
        this.url = head.url;
        this.redirected = head.redirected;
        this.type = head.type;
        this.hold = move(holder);
    }
    constructor(body: owned<ReadableStream>) {
        const holder = new BodyHold(move(body));
        const head = responseHead(holder, null);
        this.status = head.status;
        this.statusText = head.statusText;
        this.ok = head.ok;
        this.headers = head.headers.clone();
        this.url = head.url;
        this.redirected = head.redirected;
        this.type = head.type;
        this.hold = move(holder);
    }
    constructor(body: owned<ReadableStream>, init: ResponseInit) {
        const holder = new BodyHold(move(body));
        const head = responseHead(holder, init);
        this.status = head.status;
        this.statusText = head.statusText;
        this.ok = head.ok;
        this.headers = head.headers.clone();
        this.url = head.url;
        this.redirected = head.redirected;
        this.type = head.type;
        this.hold = move(holder);
    }
    constructor(body: FormData) {
        const holder = new BodyHold(body);
        const head = responseHead(holder, null);
        this.status = head.status;
        this.statusText = head.statusText;
        this.ok = head.ok;
        this.headers = head.headers.clone();
        this.url = head.url;
        this.redirected = head.redirected;
        this.type = head.type;
        this.hold = move(holder);
    }
    constructor(body: FormData, init: ResponseInit) {
        const holder = new BodyHold(body);
        const head = responseHead(holder, init);
        this.status = head.status;
        this.statusText = head.statusText;
        this.ok = head.ok;
        this.headers = head.headers.clone();
        this.url = head.url;
        this.redirected = head.redirected;
        this.type = head.type;
        this.hold = move(holder);
    }
    constructor(body: Blob) {
        const holder = new BodyHold(body);
        const head = responseHead(holder, null);
        this.status = head.status;
        this.statusText = head.statusText;
        this.ok = head.ok;
        this.headers = head.headers.clone();
        this.url = head.url;
        this.redirected = head.redirected;
        this.type = head.type;
        this.hold = move(holder);
    }
    constructor(body: Blob, init: ResponseInit) {
        const holder = new BodyHold(body);
        const head = responseHead(holder, init);
        this.status = head.status;
        this.statusText = head.statusText;
        this.ok = head.ok;
        this.headers = head.headers.clone();
        this.url = head.url;
        this.redirected = head.redirected;
        this.type = head.type;
        this.hold = move(holder);
    }
    constructor(body: null) {
        const holder = new BodyHold();
        const head = responseHead(holder, null);
        this.status = head.status;
        this.statusText = head.statusText;
        this.ok = head.ok;
        this.headers = head.headers.clone();
        this.url = head.url;
        this.redirected = head.redirected;
        this.type = head.type;
        this.hold = move(holder);
    }
    constructor(body: null, init: ResponseInit) {
        const holder = new BodyHold();
        const head = responseHead(holder, init);
        this.status = head.status;
        this.statusText = head.statusText;
        this.ok = head.ok;
        this.headers = head.headers.clone();
        this.url = head.url;
        this.redirected = head.redirected;
        this.type = head.type;
        this.hold = move(holder);
    }
    constructor(handle: NativeResponse, hold: owned<BodyHold>) {
        this.status = handle.status;
        this.statusText = handle.statusText;
        this.ok = handle.ok;
        this.headers = handle.headers.clone();
        this.url = handle.url;
        this.redirected = handle.redirected;
        this.type = handle.type;
        this.hold = move(hold);
    }

    static redirect(url: string, status: int32): Response {
        if (status !== 301 && status !== 302 && status !== 303 && status !== 307 && status !== 308) {
            throw new Error("ERR_INVALID_ARG_VALUE: Invalid redirect status");
        }
        if (!URL.canParse(url)) {
            throw new Error("ERR_INVALID_ARG_VALUE: Invalid redirect location");
        }
        let headers = new Headers();
        headers.set("location", new URL(url).href());
        return new Response(
            new NativeResponse(status, "", move(headers), { type: "default", url: "", redirected: false }),
            new BodyHold(),
        );
    }

    static error(): Response {
        return new Response(
            new NativeResponse(0, "", new Headers(), { type: "error", url: "", redirected: false }),
            new BodyHold(),
        );
    }

    bodyUsed(): boolean {
        return this.hold.used();
    }
    body(this: mut<Response>): ReadableStream | null {
        return this.hold.body();
    }
    values(this: mut<Response>): AsyncSequence<uint8[]> | null {
        return this.hold.values();
    }
    async bytes(this: mut<Response>): Task<uint8[]> {
        return await this.hold.bytes();
    }
    async text(this: mut<Response>): Task<string> {
        return decodeUtf8(await this.hold.bytes());
    }
    async blob(this: mut<Response>): Task<Blob> {
        const type = this.headers.get("content-type") ?? "";
        return blobFromBytes(await this.hold.bytes(), type);
    }

    async formData(this: mut<Response>): Task<FormData> {
        const type = this.headers.get("content-type") ?? "";
        return parseForm(await this.hold.bytes(), type);
    }

    clone(this: mut<Response>): Response {
        return new Response(new NativeResponse(this), this.hold.clone());
    }
    async readChunk(this: mut<Response>): Task<uint8[] | null> {
        return await this.hold.readChunk();
    }
    cancelBody(this: mut<Response>): void {
        this.hold.cancel();
    }
}
