import { Clone } from "lang:capabilities";
import { AsyncSequence } from "lang:sequences";
import { sourceStream, valuesOf } from "../streams/sequence";
import {
    HostHeaders,
    HostHeaderRecord,
    ReceivedHeader_Object,
    HostRequestBody,
    HostRequestDetails_Object,
    HostRequestOptions,
    nativeRequestClone,
    nativeRequestCreateStream as jsNativeRequestCreateStream,
    nativeRequestTakeSequence as jsNativeRequestTakeSequence,
    nativeRequestCreate as jsNativeRequestCreate,
    nativeRequestDetails as jsNativeRequestDetails,
    nativeRequestHasBody,
    nativeRequestHeaderPairs as jsNativeRequestHeaderPairs,
    nativeRequestReadAll,
    nativeRequestReplaceHeaders as jsNativeRequestReplaceHeaders,
    nativeRequestUsed,
} from "./request-host.js";
// Owns Request, its platform handle and its construction helpers.
import { FetchInput } from "./handles";
import type { AbortSignal } from "../abort";
import { ReadableStream } from "../streams";
import type { URL } from "../url";
import type { NativeFormData, NativeRequest } from "./handles";
import type { RequestInit } from "./model";
import { Blob, Headers, recordsOf, headersFromRecords } from "./entities";
import type { HeaderRecord } from "./entities";
import { BodyHold, ReadCancel, createRequestGuard } from "./body";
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
import { FormData, nativeFormFromPublic, parseFormData } from "./formdata";

type RequestDetails = {
    url: string;
    method: string;
    redirect: string;
    mode: string;
    credentials: string;
    cache: string;
    integrity: string;
    keepalive: boolean;
    destination: string;
    referrer: string;
    referrerPolicy: string;
};

type RequestOptions = {
    method: string | null;
    headerPairs: HeaderRecord[] | null;
    redirect: string | null;
    mode: string | null;
    credentials: string | null;
    cache: string | null;
    integrity: string | null;
    keepalive: boolean | null;
    referrer: string | null;
    referrerPolicy: string | null;
    duplex: string | null;
    priority: string | null;
};
type RequestBody = { text: string | null; form: NativeFormData | null };
function nativeRequestCreate(
    base: NativeRequest | null,
    url: string,
    options: RequestOptions,
    body: RequestBody,
    bytes: uint8[] | null,
): NativeRequest {
    if (bytes === null) {
        return jsNativeRequestCreate(base, url, sendRequestOptions(options), sendRequestBody(body));
    }
    return jsNativeRequestCreate(base, url, sendRequestOptions(options), sendRequestBody(body), bytes);
}
function nativeRequestCreateStream(
    base: NativeRequest | null,
    url: string,
    options: RequestOptions,
    sequence: owned<AsyncSequence<uint8[]>>,
    blobType: string,
): NativeRequest {
    return jsNativeRequestCreateStream(base, url, sendRequestOptions(options), sourceStream(move(sequence)), blobType);
}
function nativeRequestDetails(request: NativeRequest): RequestDetails {
    return readRequestDetails(jsNativeRequestDetails(request));
}
function nativeRequestHeaderPairs(request: NativeRequest): HeaderRecord[] {
    return readHeaderRecordList(jsNativeRequestHeaderPairs(request));
}

function nativeRequestReplaceHeaders(request: NativeRequest, pairs: HeaderRecord[]): void {
    jsNativeRequestReplaceHeaders(request, sendHeaderRecordList(pairs));
}

function nativeRequestTakeSequence(request: NativeRequest): AsyncSequence<uint8[]> {
    return valuesOf(jsNativeRequestTakeSequence(request));
}

function requestOptions(init: RequestInit | null): RequestOptions {
    if (init === null) {
        return {
            method: null,
            headerPairs: null,
            redirect: null,
            mode: null,
            credentials: null,
            cache: null,
            integrity: null,
            keepalive: null,
            referrer: null,
            referrerPolicy: null,
            duplex: null,
            priority: null,
        };
    }
    let headerPairs: HeaderRecord[] | null = null;
    if (init.headers !== null) {
        headerPairs = recordsOf(init.headers);
    }
    return {
        method: init.method,
        headerPairs: move(headerPairs),
        redirect: checkRedirect(init.redirect),
        mode: checkMode(init.mode),
        credentials: checkCredentials(init.credentials),
        cache: checkCache(init.cache),
        integrity: init.integrity,
        keepalive: init.keepalive,
        referrer: init.referrer,
        referrerPolicy: checkReferrerPolicy(init.referrerPolicy),
        duplex: checkDuplex(init.duplex),
        priority: checkPriority(init.priority),
    };
}

export function createNativeRequest(base: NativeRequest | null, url: string, init: RequestInit | null): NativeRequest {
    const options = requestOptions(init);
    if (init !== null && init.body !== null) {
        if (is<string>(init.body)) {
            return nativeRequestCreate(base, url, options, { text: init.body, form: null }, null);
        }
        if (is<uint8[]>(init.body)) {
            return nativeRequestCreate(base, url, options, { text: null, form: null }, init.body);
        }
        if (is<FormData>(init.body)) {
            let form = nativeFormFromPublic(init.body);
            return nativeRequestCreate(base, url, options, { text: null, form }, null);
        }
        if (is<Blob>(init.body)) {
            let stream = init.body.stream();
            let sequence = stream.values();
            return nativeRequestCreateStream(base, url, options, move(sequence), init.body.type);
        }
        let sequence = init.body.values();
        return nativeRequestCreateStream(base, url, options, move(sequence), "");
    }
    return nativeRequestCreate(base, url, options, { text: null, form: null }, null);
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
        const handle = createNativeRequest(null, input, null);
        const signal = linkedSignal(null);
        const info = nativeRequestDetails(handle);
        this.handle = handle;
        this.signal = move(signal);
        this.url = info.url;
        this.method = info.method;
        this.redirect = info.redirect;
        this.mode = info.mode;
        this.credentials = info.credentials;
        this.cache = info.cache;
        this.integrity = info.integrity;
        this.keepalive = info.keepalive;
        this.destination = info.destination;
        this.referrer = info.referrer;
        this.referrerPolicy = info.referrerPolicy;
        this.headers = headersFromRecords(nativeRequestHeaderPairs(handle));
    }

    constructor(input: string, init: RequestInit) {
        const handle = createNativeRequest(null, input, init);
        const signal = linkedSignal(init.signal);
        const info = nativeRequestDetails(handle);
        this.handle = handle;
        this.signal = move(signal);
        this.url = info.url;
        this.method = info.method;
        this.redirect = info.redirect;
        this.mode = info.mode;
        this.credentials = info.credentials;
        this.cache = info.cache;
        this.integrity = info.integrity;
        this.keepalive = info.keepalive;
        this.destination = info.destination;
        this.referrer = info.referrer;
        this.referrerPolicy = info.referrerPolicy;
        this.headers = headersFromRecords(nativeRequestHeaderPairs(handle));
    }

    constructor(input: URL) {
        const handle = createNativeRequest(null, input.href(), null);
        const signal = linkedSignal(null);
        const info = nativeRequestDetails(handle);
        this.handle = handle;
        this.signal = move(signal);
        this.url = info.url;
        this.method = info.method;
        this.redirect = info.redirect;
        this.mode = info.mode;
        this.credentials = info.credentials;
        this.cache = info.cache;
        this.integrity = info.integrity;
        this.keepalive = info.keepalive;
        this.destination = info.destination;
        this.referrer = info.referrer;
        this.referrerPolicy = info.referrerPolicy;
        this.headers = headersFromRecords(nativeRequestHeaderPairs(handle));
    }

    constructor(input: URL, init: RequestInit) {
        const handle = createNativeRequest(null, input.href(), init);
        const signal = linkedSignal(init.signal);
        const info = nativeRequestDetails(handle);
        this.handle = handle;
        this.signal = move(signal);
        this.url = info.url;
        this.method = info.method;
        this.redirect = info.redirect;
        this.mode = info.mode;
        this.credentials = info.credentials;
        this.cache = info.cache;
        this.integrity = info.integrity;
        this.keepalive = info.keepalive;
        this.destination = info.destination;
        this.referrer = info.referrer;
        this.referrerPolicy = info.referrerPolicy;
        this.headers = headersFromRecords(nativeRequestHeaderPairs(handle));
    }

    constructor(input: Request) {
        nativeRequestReplaceHeaders(input.handle, recordsOf(input.headers));
        const handle = createNativeRequest(input.handle, "", null);
        const signal = linkedSignal(input.signal);
        const info = nativeRequestDetails(handle);
        this.handle = handle;
        this.signal = move(signal);
        this.url = info.url;
        this.method = info.method;
        this.redirect = info.redirect;
        this.mode = info.mode;
        this.credentials = info.credentials;
        this.cache = info.cache;
        this.integrity = info.integrity;
        this.keepalive = info.keepalive;
        this.destination = info.destination;
        this.referrer = info.referrer;
        this.referrerPolicy = info.referrerPolicy;
        this.headers = headersFromRecords(nativeRequestHeaderPairs(handle));
    }

    constructor(input: Request, init: RequestInit) {
        nativeRequestReplaceHeaders(input.handle, recordsOf(input.headers));
        const handle = createNativeRequest(input.handle, "", init);
        const signal = init.signal !== null ? linkedSignal(init.signal) : linkedSignal(input.signal);
        const info = nativeRequestDetails(handle);
        this.handle = handle;
        this.signal = move(signal);
        this.url = info.url;
        this.method = info.method;
        this.redirect = info.redirect;
        this.mode = info.mode;
        this.credentials = info.credentials;
        this.cache = info.cache;
        this.integrity = info.integrity;
        this.keepalive = info.keepalive;
        this.destination = info.destination;
        this.referrer = info.referrer;
        this.referrerPolicy = info.referrerPolicy;
        this.headers = headersFromRecords(nativeRequestHeaderPairs(handle));
    }

    private constructor(handle: NativeRequest, signal: owned<AbortSignal>) {
        const info = nativeRequestDetails(handle);
        this.handle = handle;
        this.signal = move(signal);
        this.url = info.url;
        this.method = info.method;
        this.redirect = info.redirect;
        this.mode = info.mode;
        this.credentials = info.credentials;
        this.cache = info.cache;
        this.integrity = info.integrity;
        this.keepalive = info.keepalive;
        this.destination = info.destination;
        this.referrer = info.referrer;
        this.referrerPolicy = info.referrerPolicy;
        this.headers = headersFromRecords(nativeRequestHeaderPairs(handle));
    }

    prepare(target: mut<FetchInput<NativeRequest>>): void {
        if (this.bodyUsed()) {
            throw new Error("ERR_BODY_USED: The request body has already been used");
        }
        nativeRequestReplaceHeaders(this.handle, recordsOf(this.headers));
        target.value = this.handle;
    }

    bodyUsed(): boolean {
        return nativeRequestUsed(this.handle);
    }

    body(this: mut<Request>): ReadableStream | null {
        if (!nativeRequestHasBody(this.handle)) {
            return null;
        }
        let sequence = nativeRequestTakeSequence(this.handle);
        return new ReadableStream(move(sequence), new BodyHold(createRequestGuard(this.handle), null));
    }

    values(this: mut<Request>): AsyncSequence<uint8[]> | null {
        if (!nativeRequestHasBody(this.handle)) {
            return null;
        }
        let sequence = nativeRequestTakeSequence(this.handle);
        return move(sequence);
    }

    async bytes(this: mut<Request>): Task<uint8[]> {
        const handle = this.handle;
        const guard = createRequestGuard(handle);
        let active = new ReadCancel(guard, null);
        try {
            const data = await nativeRequestReadAll(handle);
            active.finish();
            return move(data);
        } catch (error) {
            active.complete();
            throw move(error);
        }
    }

    async text(this: mut<Request>): Task<string> {
        const task = this.bytes();
        const data = await move(task);
        return decodeUtf8(data);
    }

    async blob(this: mut<Request>): Task<Blob> {
        const type = this.headers.get("content-type") ?? "";
        const task = this.bytes();
        const data = await move(task);
        return new Blob(data, type);
    }

    async formData(this: mut<Request>): Task<FormData> {
        const type = this.headers.get("content-type") ?? "";
        const task = this.bytes();
        const data = await move(task);
        return await parseFormData(move(data), type);
    }

    clone(this: mut<Request>): Request {
        if (this.bodyUsed()) {
            throw new Error("ERR_BODY_USED: Cannot clone a Request whose body has been consumed");
        }
        nativeRequestReplaceHeaders(this.handle, recordsOf(this.headers));
        const handle = nativeRequestClone(this.handle);
        const signal = linkedSignal(this.signal);
        return new Request(handle, move(signal));
    }
}

function sendHeaderRecord(item: HeaderRecord): HostHeaderRecord {
    return new HostHeaderRecord(item.name, item.value);
}

function sendHeaderRecordList(items: HeaderRecord[]): HostHeaderRecord[] {
    let result: HostHeaderRecord[] = [];
    result.reserve(items.len());
    for (const item of items) {
        result.push(sendHeaderRecord(item));
    }
    return move(result);
}

function sendHeaderRecordListOrNull(item: HeaderRecord[] | null): HostHeaders | null {
    if (item === null) {
        return null;
    }
    return new HostHeaders(sendHeaderRecordList(item));
}

function sendRequestOptions(item: RequestOptions): HostRequestOptions {
    return new HostRequestOptions(
        item.method,
        sendHeaderRecordListOrNull(item.headerPairs),
        item.redirect,
        item.mode,
        item.credentials,
        item.cache,
        item.integrity,
        item.keepalive,
        item.referrer,
        item.referrerPolicy,
        item.duplex,
        item.priority,
    );
}

function sendRequestBody(item: RequestBody): HostRequestBody {
    return new HostRequestBody(item.text, item.form);
}

function readRequestDetails(item: HostRequestDetails_Object): RequestDetails {
    return {
        url: item.url(),
        method: item.method(),
        redirect: item.redirect(),
        mode: item.mode(),
        credentials: item.credentials(),
        cache: item.cache(),
        integrity: item.integrity(),
        keepalive: item.keepalive(),
        destination: item.destination(),
        referrer: item.referrer(),
        referrerPolicy: item.referrerPolicy(),
    };
}

function readHeaderRecord(item: ReceivedHeader_Object): HeaderRecord {
    return {
        name: item.name(),
        value: item.value(),
    };
}

function readHeaderRecordList(items: ReceivedHeader_Object[]): HeaderRecord[] {
    let result: HeaderRecord[] = [];
    result.reserve(items.len());
    for (const item of items) {
        result.push(readHeaderRecord(item));
    }
    return move(result);
}
