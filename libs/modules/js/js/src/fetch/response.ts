import { replace } from "common:ownership";
import { AsyncSequence } from "lang:sequences";
import { sourceStream, valuesOf } from "../streams/sequence";
import { int32From } from "common:numbers/exact";
import {
    HostChunkResult_Object,
    HostHeaderRecord,
    ReceivedHeader_Object,
    HostResponseDetails_Object,
    nativeResponseCancel,
    nativeResponseClone,
    nativeResponseCreateStream as jsNativeResponseCreateStream,
    nativeResponseTakeSequence as jsNativeResponseTakeSequence,
    nativeResponseCreate as jsNativeResponseCreate,
    nativeResponseCreateBytes as jsNativeResponseCreateBytes,
    nativeResponseDetails as jsNativeResponseDetails,
    nativeResponseError,
    nativeResponseHasBody,
    nativeResponseHeaderPairs as jsNativeResponseHeaderPairs,
    nativeResponseReadAll,
    nativeResponseReadChunk as jsNativeResponseReadChunk,
    nativeResponseRedirect as jsNativeResponseRedirect,
    nativeResponseUsed,
} from "./response-host.js";
// Owns Response, its platform handle and its body consumption methods.
import { ReadableStream } from "../streams";
import type { NativeFormData, NativeResponse } from "./handles";
import { ResponseInit } from "./model";
import { Blob, Headers, recordsOf, headersFromRecords } from "./entities";
import type { HeaderRecord } from "./entities";
import { BodyHold, ReadCancel, createResponseGuard, guardedSequence } from "./body";
import { decodeUtf8 } from "./validation";
import { FormData, nativeFormFromPublic, parseFormData } from "./formdata";

type ResponseDetails = {
    status: int32;
    statusText: string;
    ok: boolean;
    url: string;
    redirected: boolean;
    type: string;
};
type ChunkResult = { done: boolean; value: uint8[] | null };

function nativeResponseCreate(
    bodyText: string | null,
    bodyForm: NativeFormData | null,
    status: int32,
    statusText: string,
    headerPairs: HeaderRecord[] | null,
): NativeResponse {
    if (headerPairs === null) {
        return jsNativeResponseCreate(bodyText, bodyForm, float64(status), statusText);
    }
    return jsNativeResponseCreate(bodyText, bodyForm, float64(status), statusText, sendHeaderRecordList(headerPairs));
}
function nativeResponseCreateBytes(
    body: Slice<uint8>,
    status: int32,
    statusText: string,
    headerPairs: HeaderRecord[] | null,
): NativeResponse {
    if (headerPairs === null) {
        return jsNativeResponseCreateBytes(body, float64(status), statusText);
    }
    return jsNativeResponseCreateBytes(body, float64(status), statusText, sendHeaderRecordList(headerPairs));
}
function nativeResponseCreateStream(
    sequence: owned<AsyncSequence<uint8[]>>,
    blobType: string,
    status: int32,
    statusText: string,
    headerPairs: HeaderRecord[] | null,
): NativeResponse {
    const stream = sourceStream(move(sequence));
    if (headerPairs === null) {
        return jsNativeResponseCreateStream(stream, blobType, float64(status), statusText);
    }
    return jsNativeResponseCreateStream(
        stream,
        blobType,
        float64(status),
        statusText,
        sendHeaderRecordList(headerPairs),
    );
}
function nativeResponseRedirect(url: string, status: int32): NativeResponse {
    return jsNativeResponseRedirect(url, float64(status));
}

function nativeResponseDetails(response: NativeResponse): ResponseDetails {
    return readResponseDetails(jsNativeResponseDetails(response));
}
function nativeResponseHeaderPairs(response: NativeResponse): HeaderRecord[] {
    return readHeaderRecordList(jsNativeResponseHeaderPairs(response));
}

async function nativeResponseReadChunk(response: NativeResponse): Task<ChunkResult> {
    const result = await jsNativeResponseReadChunk(response);
    return readChunkResult(result);
}
function nativeResponseTakeSequence(response: NativeResponse): AsyncSequence<uint8[]> {
    return valuesOf(jsNativeResponseTakeSequence(response));
}

function resolveStatus(status: int32 | null): int32 {
    if (status === null) {
        return 200;
    }
    if (status < 200 || status > 599) {
        throw new Error("ERR_INVALID_ARG_VALUE: Invalid response status");
    }
    return status;
}

function checkNullBodyStatus(status: int32, hasBody: boolean): void {
    if (hasBody && (status === 204 || status === 205 || status === 304)) {
        throw new Error("ERR_INVALID_ARG_VALUE: A null body status cannot have a body");
    }
}

type ResponseOptions = { status: int32; statusText: string; headerPairs: HeaderRecord[] | null };

function responseOptions(init: ResponseInit | null, hasBody: boolean): ResponseOptions {
    let status: int32 = 200;
    let statusText = "";
    let headerPairs: HeaderRecord[] | null = null;
    if (init !== null) {
        status = resolveStatus(init.status);
        checkNullBodyStatus(status, hasBody);
        if (init.statusText !== null) {
            statusText = init.statusText;
        }
        if (init.headers !== null) {
            headerPairs = recordsOf(init.headers);
        }
    }
    return { status, statusText, headerPairs: move(headerPairs) };
}

function responseHandleText(body: string | null, hasBody: boolean, init: ResponseInit | null): NativeResponse {
    const { status, statusText, headerPairs } = responseOptions(init, hasBody);
    return nativeResponseCreate(body, null, status, statusText, headerPairs);
}

function responseHandleBytes(body: Slice<uint8>, init: ResponseInit | null): NativeResponse {
    const { status, statusText, headerPairs } = responseOptions(init, true);
    return nativeResponseCreateBytes(body, status, statusText, headerPairs);
}

function responseHandleStream(
    sequence: owned<AsyncSequence<uint8[]>>,
    blobType: string,
    init: ResponseInit | null,
): NativeResponse {
    const { status, statusText, headerPairs } = responseOptions(init, true);
    return nativeResponseCreateStream(move(sequence), blobType, status, statusText, headerPairs);
}

function responseHandleForm(form: FormData, init: ResponseInit | null): NativeResponse {
    const { status, statusText, headerPairs } = responseOptions(init, true);
    let nativeForm = nativeFormFromPublic(form);
    return nativeResponseCreate(null, nativeForm, status, statusText, headerPairs);
}

export class Response {
    private readonly handle: NativeResponse;
    private guard: BodyHold | null;
    readonly status: int32;
    readonly statusText: string;
    readonly ok: boolean;
    readonly headers: Headers;
    readonly url: string;
    readonly redirected: boolean;
    readonly type: string;

    constructor() {
        const handle = responseHandleText(null, false, null);
        const guard = createResponseGuard(handle);
        const info = nativeResponseDetails(handle);
        this.handle = handle;
        this.guard = new BodyHold(guard, null);
        this.status = info.status;
        this.statusText = info.statusText;
        this.ok = info.ok;
        this.headers = headersFromRecords(nativeResponseHeaderPairs(handle));
        this.url = info.url;
        this.redirected = info.redirected;
        this.type = info.type;
    }

    constructor(body: Slice<uint8>) {
        const handle = responseHandleBytes(body, null);
        const guard = createResponseGuard(handle);
        const info = nativeResponseDetails(handle);
        this.handle = handle;
        this.guard = new BodyHold(guard, null);
        this.status = info.status;
        this.statusText = info.statusText;
        this.ok = info.ok;
        this.headers = headersFromRecords(nativeResponseHeaderPairs(handle));
        this.url = info.url;
        this.redirected = info.redirected;
        this.type = info.type;
    }

    constructor(body: Slice<uint8>, init: ResponseInit) {
        const handle = responseHandleBytes(body, init);
        const guard = createResponseGuard(handle);
        const info = nativeResponseDetails(handle);
        this.handle = handle;
        this.guard = new BodyHold(guard, null);
        this.status = info.status;
        this.statusText = info.statusText;
        this.ok = info.ok;
        this.headers = headersFromRecords(nativeResponseHeaderPairs(handle));
        this.url = info.url;
        this.redirected = info.redirected;
        this.type = info.type;
    }

    constructor(body: string) {
        const handle = responseHandleText(body, true, null);
        const guard = createResponseGuard(handle);
        const info = nativeResponseDetails(handle);
        this.handle = handle;
        this.guard = new BodyHold(guard, null);
        this.status = info.status;
        this.statusText = info.statusText;
        this.ok = info.ok;
        this.headers = headersFromRecords(nativeResponseHeaderPairs(handle));
        this.url = info.url;
        this.redirected = info.redirected;
        this.type = info.type;
    }

    constructor(body: string, init: ResponseInit) {
        const handle = responseHandleText(body, true, init);
        const guard = createResponseGuard(handle);
        const info = nativeResponseDetails(handle);
        this.handle = handle;
        this.guard = new BodyHold(guard, null);
        this.status = info.status;
        this.statusText = info.statusText;
        this.ok = info.ok;
        this.headers = headersFromRecords(nativeResponseHeaderPairs(handle));
        this.url = info.url;
        this.redirected = info.redirected;
        this.type = info.type;
    }

    constructor(body: owned<ReadableStream>) {
        let sequence = body.values();
        const handle = responseHandleStream(move(sequence), "", null);
        const guard = createResponseGuard(handle);
        const info = nativeResponseDetails(handle);
        this.handle = handle;
        this.guard = new BodyHold(guard, null);
        this.status = info.status;
        this.statusText = info.statusText;
        this.ok = info.ok;
        this.headers = headersFromRecords(nativeResponseHeaderPairs(handle));
        this.url = info.url;
        this.redirected = info.redirected;
        this.type = info.type;
    }

    constructor(body: owned<ReadableStream>, init: ResponseInit) {
        let sequence = body.values();
        const handle = responseHandleStream(move(sequence), "", init);
        const guard = createResponseGuard(handle);
        const info = nativeResponseDetails(handle);
        this.handle = handle;
        this.guard = new BodyHold(guard, null);
        this.status = info.status;
        this.statusText = info.statusText;
        this.ok = info.ok;
        this.headers = headersFromRecords(nativeResponseHeaderPairs(handle));
        this.url = info.url;
        this.redirected = info.redirected;
        this.type = info.type;
    }

    constructor(body: FormData) {
        const handle = responseHandleForm(body, null);
        const guard = createResponseGuard(handle);
        const info = nativeResponseDetails(handle);
        this.handle = handle;
        this.guard = new BodyHold(guard, null);
        this.status = info.status;
        this.statusText = info.statusText;
        this.ok = info.ok;
        this.headers = headersFromRecords(nativeResponseHeaderPairs(handle));
        this.url = info.url;
        this.redirected = info.redirected;
        this.type = info.type;
    }

    constructor(body: FormData, init: ResponseInit) {
        const handle = responseHandleForm(body, init);
        const guard = createResponseGuard(handle);
        const info = nativeResponseDetails(handle);
        this.handle = handle;
        this.guard = new BodyHold(guard, null);
        this.status = info.status;
        this.statusText = info.statusText;
        this.ok = info.ok;
        this.headers = headersFromRecords(nativeResponseHeaderPairs(handle));
        this.url = info.url;
        this.redirected = info.redirected;
        this.type = info.type;
    }

    constructor(body: Blob) {
        let stream = body.stream();
        let sequence = stream.values();
        const handle = responseHandleStream(move(sequence), body.type, null);
        const guard = createResponseGuard(handle);
        const info = nativeResponseDetails(handle);
        this.handle = handle;
        this.guard = new BodyHold(guard, null);
        this.status = info.status;
        this.statusText = info.statusText;
        this.ok = info.ok;
        this.headers = headersFromRecords(nativeResponseHeaderPairs(handle));
        this.url = info.url;
        this.redirected = info.redirected;
        this.type = info.type;
    }

    constructor(body: Blob, init: ResponseInit) {
        let stream = body.stream();
        let sequence = stream.values();
        const handle = responseHandleStream(move(sequence), body.type, init);
        const guard = createResponseGuard(handle);
        const info = nativeResponseDetails(handle);
        this.handle = handle;
        this.guard = new BodyHold(guard, null);
        this.status = info.status;
        this.statusText = info.statusText;
        this.ok = info.ok;
        this.headers = headersFromRecords(nativeResponseHeaderPairs(handle));
        this.url = info.url;
        this.redirected = info.redirected;
        this.type = info.type;
    }

    constructor(body: null) {
        const handle = responseHandleText(null, false, null);
        const guard = createResponseGuard(handle);
        const info = nativeResponseDetails(handle);
        this.handle = handle;
        this.guard = new BodyHold(guard, null);
        this.status = info.status;
        this.statusText = info.statusText;
        this.ok = info.ok;
        this.headers = headersFromRecords(nativeResponseHeaderPairs(handle));
        this.url = info.url;
        this.redirected = info.redirected;
        this.type = info.type;
    }

    constructor(body: null, init: ResponseInit) {
        const handle = responseHandleText(null, false, init);
        const guard = createResponseGuard(handle);
        const info = nativeResponseDetails(handle);
        this.handle = handle;
        this.guard = new BodyHold(guard, null);
        this.status = info.status;
        this.statusText = info.statusText;
        this.ok = info.ok;
        this.headers = headersFromRecords(nativeResponseHeaderPairs(handle));
        this.url = info.url;
        this.redirected = info.redirected;
        this.type = info.type;
    }

    constructor(handle: NativeResponse, hold: owned<BodyHold>) {
        const info = nativeResponseDetails(handle);
        this.handle = handle;
        this.guard = move(hold);
        this.status = info.status;
        this.statusText = info.statusText;
        this.ok = info.ok;
        this.headers = headersFromRecords(nativeResponseHeaderPairs(handle));
        this.url = info.url;
        this.redirected = info.redirected;
        this.type = info.type;
    }

    static redirect(url: string, status: int32): Response {
        const handle = nativeResponseRedirect(url, status);
        const guard = createResponseGuard(handle);
        return new Response(handle, new BodyHold(guard, null));
    }

    static error(): Response {
        const handle = nativeResponseError();
        const guard = createResponseGuard(handle);
        return new Response(handle, new BodyHold(guard, null));
    }

    bodyUsed(): boolean {
        return nativeResponseUsed(this.handle);
    }

    private transfer(this: mut<Response>): { sequence: AsyncSequence<uint8[]>; hold: BodyHold } {
        const hold = replace(this.guard, null);
        if (hold === null) {
            throw new Error("ERR_BODY_USED: The body has already been used");
        }
        let sequence: AsyncSequence<uint8[]>;
        try {
            sequence = nativeResponseTakeSequence(this.handle);
        } catch (error) {
            this.guard = move(hold);
            throw move(error);
        }
        return { sequence: move(sequence), hold: move(hold) };
    }

    private reading(): ReadCancel {
        if (this.guard === null) {
            throw new Error("ERR_BODY_USED: The body has already been used");
        }
        return this.guard.reading();
    }

    body(this: mut<Response>): ReadableStream | null {
        if (!nativeResponseHasBody(this.handle)) {
            return null;
        }
        const { sequence, hold } = this.transfer();
        return new ReadableStream(move(sequence), move(hold));
    }

    values(this: mut<Response>): AsyncSequence<uint8[]> | null {
        if (!nativeResponseHasBody(this.handle)) {
            return null;
        }
        const { sequence, hold } = this.transfer();
        let wrapped = guardedSequence(move(sequence), move(hold));
        return move(wrapped);
    }

    async bytes(this: mut<Response>): Task<uint8[]> {
        const handle = this.handle;
        let active = this.reading();
        try {
            const data = await nativeResponseReadAll(handle);
            active.finish();
            return move(data);
        } catch (error) {
            active.complete();
            throw move(error);
        }
    }

    async text(this: mut<Response>): Task<string> {
        const task = this.bytes();
        const data = await move(task);
        return decodeUtf8(data);
    }

    async blob(this: mut<Response>): Task<Blob> {
        const type = this.headers.get("content-type") ?? "";
        const task = this.bytes();
        const data = await move(task);
        return new Blob(data, type);
    }

    async formData(this: mut<Response>): Task<FormData> {
        const type = this.headers.get("content-type") ?? "";
        const task = this.bytes();
        const data = await move(task);
        return await parseFormData(move(data), type);
    }

    clone(this: mut<Response>): Response {
        if (this.guard === null || this.bodyUsed()) {
            throw new Error("ERR_BODY_USED: Cannot clone a Response whose body has been consumed");
        }
        const handle = nativeResponseClone(this.handle);
        const guard = createResponseGuard(handle);
        return new Response(handle, new BodyHold(guard, this.guard.signal));
    }

    async readChunk(this: mut<Response>): Task<uint8[] | null> {
        const handle = this.handle;
        let active = this.reading();
        try {
            const result = await nativeResponseReadChunk(handle);
            const { done, value } = move(result);
            if (done) {
                active.finish();
            } else {
                active.complete();
            }
            if (done) {
                return null;
            }
            return move(value);
        } catch (error) {
            active.complete();
            throw move(error);
        }
    }

    cancelBody(this: mut<Response>): void {
        nativeResponseCancel(this.handle);
        const hold = replace(this.guard, null);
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

function readResponseDetails(item: HostResponseDetails_Object): ResponseDetails {
    return {
        status: int32From(item.status()),
        statusText: item.statusText(),
        ok: item.ok(),
        url: item.url(),
        redirected: item.redirected(),
        type: item.type(),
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

function readChunkResult(item: HostChunkResult_Object): ChunkResult {
    return {
        done: item.done(),
        value: item.value(),
    };
}
