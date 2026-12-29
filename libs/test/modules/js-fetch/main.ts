import {
    Blob,
    File,
    FormData,
    FormDataEntry,
    HeaderEntry,
    HeaderPair,
    Headers,
    Request,
    RequestInit,
    Response,
    ResponseInit,
    fetch,
} from "js:fetch";
import { URL } from "js:url";

export function main(): void {
    let headers = new Headers();
    headers.set("X-Test", "a");
    if ((headers.get("x-test") ?? "") !== "a") {
        throw new Error("header");
    }
}

// The checker validates these calls without executing host operations.

function observe<T>(value: T): void {}

function checkBlobFields(subject: Blob): void {
    observe(subject.size);
    observe(subject.type);
}

function checkBlobConstruction(text: string, mediaType: string): void {
    new Blob(text, mediaType);
}
function checkBlobBytes(subject: Blob): void {
    subject.bytes();
}
function checkBlobText(subject: Blob): void {
    subject.text();
}
function checkBlobStream(subject: Blob): void {
    subject.stream();
}
function checkBlobSlice(subject: Blob, start: int64): void {
    subject.slice(start);
}

function checkFileFields(subject: File): void {
    observe(subject.name);
    observe(subject.lastModified);
    observe(subject.size);
    observe(subject.type);
}

function checkFileConstruction(data: Slice<uint8>, name: string, mediaType: string, lastModified: int64): void {
    new File(data, name, mediaType, lastModified);
}

function checkFileBytes(subject: File): void {
    subject.bytes();
}
function checkFileText(subject: File): void {
    subject.text();
}
function checkFileStream(subject: File): void {
    subject.stream();
}
function checkFileSlice(subject: File, start: int64): void {
    subject.slice(start);
}
function checkFileBlob(subject: File): void {
    subject.blob();
}
function checkFormDataConstruction(): void {
    new FormData();
}

function checkFormDataAppend(subject: mut<FormData>, name: string, value: Blob): void {
    subject.append(name, value);
}

function checkFormDataSet(subject: mut<FormData>, name: string, value: Blob): void {
    subject.set(name, value);
}
function checkFormDataGet(subject: FormData, name: string): void {
    subject.get(name);
}
function checkFormDataGetBytes(subject: FormData, name: string): void {
    subject.getBytes(name);
}
function checkFormDataGetAll(subject: FormData, name: string): void {
    subject.getAll(name);
}
function checkFormDataHas(subject: FormData, name: string): void {
    subject.has(name);
}
function checkFormDataDelete(subject: mut<FormData>, name: string): void {
    subject.delete(name);
}
function checkFormDataEntries(subject: FormData): void {
    subject.entries();
}
function checkFormDataCount(subject: FormData): void {
    subject.count();
}

function checkFormDataForEach(subject: FormData, callback: (entry: FormDataEntry) => void): void {
    subject.forEach(callback);
}

function checkFormDataEntryFields(subject: FormDataEntry): void {
    observe(subject.name);
    observe(subject.text);
    observe(subject.bytes);
    observe(subject.fileName);
}

function checkFormDataEntryConstruction(
    name: string,
    text: string | null,
    bytes: uint8[] | null,
    fileName: string | null,
): void {
    new FormDataEntry(name, text, bytes, fileName);
}

function checkHeaderEntryFields(subject: HeaderEntry): void {
    observe(subject.name);
    observe(subject.value);
}

function checkHeaderEntryConstruction(name: string, value: string): void {
    new HeaderEntry(name, value);
}

function checkHeaderPairFields(subject: HeaderPair): void {
    observe(subject.name);
    observe(subject.value);
}

function checkHeaderPairConstruction(name: string, value: string): void {
    new HeaderPair(name, value);
}
function checkHeadersConstruction(): void {
    new Headers();
}

function checkHeadersAppend(subject: mut<Headers>, name: string, value: string): void {
    subject.append(name, value);
}

function checkHeadersSet(subject: mut<Headers>, name: string, value: string): void {
    subject.set(name, value);
}
function checkHeadersGet(subject: Headers, name: string): void {
    subject.get(name);
}
function checkHeadersGetSetCookie(subject: Headers): void {
    subject.getSetCookie();
}
function checkHeadersHas(subject: Headers, name: string): void {
    subject.has(name);
}
function checkHeadersDelete(subject: mut<Headers>, name: string): void {
    subject.delete(name);
}
function checkHeadersEntries(subject: Headers): void {
    subject.entries();
}
function checkHeadersKeys(subject: Headers): void {
    subject.keys();
}
function checkHeadersValues(subject: Headers): void {
    subject.values();
}
function checkHeadersCount(subject: Headers): void {
    subject.count();
}

function checkHeadersForEach(subject: Headers, callback: (entry: HeaderEntry) => void): void {
    subject.forEach(callback);
}

function checkRequestFields(subject: Request): void {
    observe(subject.url);
    observe(subject.method);
    observe(subject.headers);
    observe(subject.redirect);
    observe(subject.mode);
    observe(subject.credentials);
    observe(subject.cache);
    observe(subject.integrity);
    observe(subject.keepalive);
    observe(subject.destination);
    observe(subject.referrer);
    observe(subject.referrerPolicy);
    observe(subject.signal);
}

function checkRequestConstruction(input: URL): void {
    new Request(input);
}
function checkRequestBodyUsed(subject: Request): void {
    subject.bodyUsed();
}
function checkRequestBody(subject: mut<Request>): void {
    subject.body();
}
function checkRequestValues(subject: mut<Request>): void {
    subject.values();
}
function checkRequestBytes(subject: mut<Request>): void {
    subject.bytes();
}
function checkRequestText(subject: mut<Request>): void {
    subject.text();
}
function checkRequestBlob(subject: mut<Request>): void {
    subject.blob();
}
function checkRequestFormData(subject: mut<Request>): void {
    subject.formData();
}
function checkRequestClone(subject: mut<Request>): void {
    subject.clone();
}

function checkRequestInitFields(subject: RequestInit): void {
    observe(subject.method);
    observe(subject.headers);
    observe(subject.body);
    observe(subject.redirect);
    observe(subject.mode);
    observe(subject.credentials);
    observe(subject.cache);
    observe(subject.integrity);
    observe(subject.keepalive);
    observe(subject.signal);
    observe(subject.referrer);
    observe(subject.referrerPolicy);
    observe(subject.duplex);
    observe(subject.priority);
}

function checkRequestInitConstruction(): void {
    new RequestInit();
}

function checkResponseFields(subject: Response): void {
    observe(subject.status);
    observe(subject.statusText);
    observe(subject.ok);
    observe(subject.headers);
    observe(subject.url);
    observe(subject.redirected);
    observe(subject.type);
}

function checkResponseConstruction(): void {
    new Response();
}
function checkResponseRedirect(url: string, status: int32): void {
    Response.redirect(url, status);
}
function checkResponseError(): void {
    Response.error();
}
function checkResponseBodyUsed(subject: Response): void {
    subject.bodyUsed();
}
function checkResponseBody(subject: mut<Response>): void {
    subject.body();
}
function checkResponseValues(subject: mut<Response>): void {
    subject.values();
}
function checkResponseBytes(subject: mut<Response>): void {
    subject.bytes();
}
function checkResponseText(subject: mut<Response>): void {
    subject.text();
}
function checkResponseBlob(subject: mut<Response>): void {
    subject.blob();
}
function checkResponseFormData(subject: mut<Response>): void {
    subject.formData();
}
function checkResponseClone(subject: mut<Response>): void {
    subject.clone();
}
function checkResponseReadChunk(subject: mut<Response>): void {
    subject.readChunk();
}
function checkResponseCancelBody(subject: mut<Response>): void {
    subject.cancelBody();
}

function checkResponseInitFields(subject: ResponseInit): void {
    observe(subject.status);
    observe(subject.statusText);
    observe(subject.headers);
}

function checkResponseInitConstruction(): void {
    new ResponseInit();
}
function checkFetch(input: URL): void {
    fetch(input);
}

function checkPreparedInputs(request: Request, data: FormData): void {
    fetch(request);
    new Response(data);
}
