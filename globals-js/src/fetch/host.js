// Owns the thin JavaScript platform bridge for the fetch family.
import { ByteCursor } from "../streams/host.js";
import { fetchPlain } from "./transport.mjs";
import {
    beginBody,
    bodyIterable,
    cancelWrapper,
    errorText,
    headerPairsOf,
    invalidValue,
    readAllFrom,
    readChunkFrom,
    requestError,
    wrapRequest,
    wrapResponse
} from "./platform.mjs";

// Headers

export function nativeHeadersEmpty() {
    return new Headers();
}

export function nativeHeadersFromPairs(pairs) {
    try {
        return new Headers(pairs.map(pair => [pair.name, pair.value]));
    } catch (error) {
        throw invalidValue(error, "Invalid header");
    }
}

export function nativeHeadersClone(headers) {
    return new Headers(headers);
}

export function nativeHeadersAppend(headers, name, value) {
    try {
        headers.append(name, value);
    } catch (error) {
        throw invalidValue(error, "Invalid header");
    }
}

export function nativeHeadersSet(headers, name, value) {
    try {
        headers.set(name, value);
    } catch (error) {
        throw invalidValue(error, "Invalid header");
    }
}

export function nativeHeadersDelete(headers, name) {
    try {
        headers.delete(name);
    } catch (error) {
        throw invalidValue(error, "Invalid header");
    }
}

export function nativeHeadersGet(headers, name) {
    try {
        return headers.get(name);
    } catch (error) {
        throw invalidValue(error, "Invalid header");
    }
}

export function nativeHeadersHas(headers, name) {
    try {
        return headers.has(name);
    } catch (error) {
        throw invalidValue(error, "Invalid header");
    }
}

export function nativeHeadersGetSetCookie(headers) {
    return headers.getSetCookie();
}

export function nativeHeadersEntries(headers) {
    return headerPairsOf(headers);
}

// Blob and File

export function nativeBlobCreateBytes(data, mediaType) {
    return { bytes: new Uint8Array(data), type: mediaType };
}

export function nativeBlobSize(blob) {
    return String(blob.bytes.length);
}

export function nativeBlobType(blob) {
    return blob.type;
}

export function nativeBlobStream(blob) {
    return new Blob([blob.bytes], { type: blob.type }).stream();
}

export function nativeBlobReadBytes(blob) {
    return new Uint8Array(blob.bytes);
}

export function nativeBlobSlice(blob, start, end, mediaType) {
    return {
        bytes: blob.bytes.subarray(Number(start), Number(end)),
        type: mediaType
    };
}

// FormData

function setFormEntry(form, entry) {
    const at = form.entries.findIndex(item => item.name === entry.name);
    if (at < 0) {
        form.entries.push(entry);
        return;
    }
    form.entries[at] = entry;
    for (let i = form.entries.length - 1; i >= 0; i -= 1) {
        if (i !== at && form.entries[i].name === entry.name) form.entries.splice(i, 1);
    }
}

function textEntry(name, text) {
    return { name, text, bytes: null, fileName: null, mediaType: "" };
}

function byteEntry(name, data, mediaType, fileName) {
    return { name, text: null, bytes: new Uint8Array(data), fileName, mediaType };
}

function platformFormData(form) {
    const result = new FormData();
    for (const entry of form.entries) {
        if (entry.text !== null) {
            result.append(entry.name, entry.text);
        } else {
            const blob = new Blob([entry.bytes], { type: entry.mediaType });
            result.append(entry.name, blob, entry.fileName);
        }
    }
    return result;
}

export function nativeFormDataEmpty() {
    return { entries: [] };
}

export function nativeFormDataAppendText(form, name, text) {
    form.entries.push(textEntry(name, text));
}

export function nativeFormDataSetText(form, name, text) {
    setFormEntry(form, textEntry(name, text));
}

export function nativeFormDataAppendBytes(form, name, data, fileName) {
    form.entries.push(byteEntry(name, data, "", fileName));
}

export function nativeFormDataSetBytes(form, name, data, fileName) {
    setFormEntry(form, byteEntry(name, data, "", fileName));
}

export function nativeFormDataAppendBlob(form, name, blob, fileName) {
    form.entries.push({ name, text: null, bytes: blob.bytes, mediaType: blob.type, fileName });
}

export function nativeFormDataSetBlob(form, name, blob, fileName) {
    setFormEntry(form, { name, text: null, bytes: blob.bytes, mediaType: blob.type, fileName });
}

export function nativeFormDataDelete(form, name) {
    form.entries = form.entries.filter(entry => entry.name !== name);
}

export function nativeFormDataEntries(form) {
    return form.entries.map(entry => ({
        name: entry.name,
        text: entry.text,
        fileName: entry.fileName
    }));
}

export function nativeFormDataBytesAt(form, index) {
    const entry = form.entries[Number(index)];
    return new Uint8Array(entry.bytes);
}

export async function nativeParseFormData(bytes, contentType) {
    try {
        const blob = new Blob([bytes], { type: contentType });
        const init = {};
        if (contentType !== "") init.headers = { "content-type": contentType };
        const response = new Response(blob, init);
        const parsed = await response.formData();
        const entries = [];
        for (const pair of parsed) {
            const name = pair[0];
            const value = pair[1];
            if (typeof value === "string") {
                entries.push({ name, text: value, bytes: null, fileName: null, mediaType: "" });
            } else {
                const data = new Uint8Array(await value.arrayBuffer());
                entries.push({ name, text: null, bytes: data, fileName: value.name, mediaType: value.type });
            }
        }
        return { entries };
    } catch (error) {
        throw invalidValue(error, "Invalid form data");
    }
}

// Guard

export function nativeFetchGuardCreate() {
    return {
        controller: new AbortController(),
        response: null,
        request: null,
        canceled: false,
        finished: false,
        message: ""
    };
}

export function nativeRequestGuard(request) {
    return {
        controller: null,
        response: null,
        request,
        canceled: false,
        finished: false,
        message: ""
    };
}

export function nativeResponseGuard(response) {
    return {
        controller: null,
        response,
        request: null,
        canceled: false,
        finished: false,
        message: ""
    };
}

export function nativeFetchGuardCancel(guard, message) {
    if (guard.canceled || guard.finished) return;
    guard.canceled = true;
    guard.message = message.length > 0 ? message : "AbortError";
    if (guard.response !== null) {
        const response = guard.response;
        guard.response = null;
        cancelWrapper(response, message);
        return;
    }
    if (guard.request !== null) {
        const request = guard.request;
        guard.request = null;
        cancelWrapper(request, message);
        return;
    }
    const controller = guard.controller;
    guard.controller = null;
    controller.abort(new Error(guard.message));
}

export function nativeFetchGuardFinish(guard) {
    guard.finished = true;
    guard.response = null;
    guard.request = null;
    guard.controller = null;
}

export async function nativeFetch(request, guard) {
    try {
        const signal = guard.controller.signal;
        const { response, redirected } = await fetchPlain(request, signal);
        if (signal.aborted) {
            void response.body?.cancel(signal.reason).catch(() => {});
            throw signal.reason;
        }
        const wrapped = wrapResponse(response, redirected);
        guard.response = wrapped;
        guard.controller = null;
        guard.request = null;
        return wrapped;
    } catch (error) {
        if (guard.canceled) throw new Error(guard.message);
        throw new Error(errorText(error, "Network request failed"));
    }
}

// Request

function requestInitFrom(options, body, defaultDuplex) {
    const init = {};
    if (options.method !== null) init.method = options.method;
    if (options.headerPairs !== null) init.headers = new Headers(options.headerPairs.entries.map(pair => [pair.name, pair.value]));
    if (body !== null) init.body = body;
    if (options.redirect !== null) init.redirect = options.redirect;
    if (options.mode !== null) init.mode = options.mode;
    if (options.credentials !== null) init.credentials = options.credentials;
    if (options.cache !== null) init.cache = options.cache;
    if (options.integrity !== null) init.integrity = options.integrity;
    if (options.keepalive !== null) init.keepalive = options.keepalive;
    if (options.referrer !== null) init.referrer = options.referrer;
    if (options.referrerPolicy !== null) init.referrerPolicy = options.referrerPolicy;
    const duplex = options.duplex !== null ? options.duplex : defaultDuplex;
    if (duplex !== null) init.duplex = duplex;
    if (options.priority !== null) init.priority = options.priority;
    return init;
}

export function nativeRequestCreate(base, url, options, body, bytes = null) {
    try {
        let value = null;
        if (body.text !== null) value = body.text;
        else if (bytes !== null) value = bytes;
        else if (body.form !== null) value = platformFormData(body.form);
        const init = requestInitFrom(options, value, null);
        const request = base !== null ? new Request(base.request, init) : new Request(url, init);
        return wrapRequest(request, value !== null || base === null || base.replayable);
    } catch (error) {
        throw requestError(error);
    }
}

export function nativeRequestCreateStream(base, url, options, stream, blobType) {
    try {
        const init = requestInitFrom(options, stream, "half");
        const request = base !== null ? new Request(base.request, init) : new Request(url, init);
        if (blobType !== "" && !request.headers.has("content-type")) {
            request.headers.append("content-type", blobType);
        }
        return wrapRequest(request, false);
    } catch (error) {
        if (!stream.locked) stream.cancel(error).catch(() => {});
        throw requestError(error);
    }
}

export function nativeRequestDetails(request) {
    const value = request.request;
    return {
        url: value.url,
        method: value.method,
        redirect: value.redirect,
        mode: value.mode,
        credentials: value.credentials,
        cache: value.cache,
        integrity: value.integrity,
        keepalive: value.keepalive,
        destination: value.destination,
        referrer: value.referrer,
        referrerPolicy: value.referrerPolicy
    };
}

export function nativeRequestHeaderPairs(request) {
    return headerPairsOf(request.request.headers);
}

export function nativeRequestUsed(request) {
    return request.used === true || request.request.bodyUsed === true;
}

export function nativeRequestHasBody(request) {
    const body = request.request.body;
    return body !== null;
}

export function nativeRequestClone(request) {
    return wrapRequest(request.request.clone(), request.replayable);
}

export function nativeRequestReplaceHeaders(request, pairs) {
    const target = request.request.headers;
    for (const key of Array.from(target.keys())) target.delete(key);
    for (const pair of pairs) target.append(pair.name, pair.value);
}

export async function nativeRequestReadAll(request) {
    return readAllFrom(request);
}

export function nativeRequestTakeSequence(request) {
    beginBody(request, "stream");
    return new ByteCursor(bodyIterable(request));
}

// Response

function responseInitFrom(status, statusText, headerPairs) {
    const init = { status, statusText };
    if (headerPairs !== null) init.headers = new Headers(headerPairs.map(pair => [pair.name, pair.value]));
    return init;
}

export function nativeResponseCreate(bodyText, bodyForm, status, statusText, headerPairs = null) {
    try {
        let body = null;
        if (bodyText !== null) body = bodyText;
        else if (bodyForm !== null) body = platformFormData(bodyForm);
        return wrapResponse(new Response(body, responseInitFrom(status, statusText, headerPairs)));
    } catch (error) {
        throw invalidValue(error, "Invalid response");
    }
}

export function nativeResponseCreateBytes(body, status, statusText, headerPairs = null) {
    try {
        return wrapResponse(new Response(
            body, responseInitFrom(status, statusText, headerPairs)));
    } catch (error) {
        throw invalidValue(error, "Invalid response");
    }
}

export function nativeResponseCreateStream(stream, blobType, status, statusText, headerPairs = null) {
    try {
        const response = new Response(stream,
            responseInitFrom(status, statusText, headerPairs));
        if (blobType !== "" && !response.headers.has("content-type")) {
            response.headers.append("content-type", blobType);
        }
        return wrapResponse(response);
    } catch (error) {
        if (!stream.locked) stream.cancel(error).catch(() => {});
        throw invalidValue(error, "Invalid response");
    }
}

export function nativeResponseRedirect(url, status) {
    try {
        return wrapResponse(Response.redirect(url, status));
    } catch (error) {
        throw invalidValue(error, "Invalid redirect");
    }
}

export function nativeResponseError() {
    return wrapResponse(Response.error());
}

export function nativeResponseDetails(response) {
    const value = response.response;
    return {
        status: value.status,
        statusText: value.statusText,
        ok: value.ok,
        url: value.url,
        redirected: response.redirected,
        type: value.type
    };
}

export function nativeResponseHeaderPairs(response) {
    return headerPairsOf(response.response.headers);
}

export function nativeResponseUsed(response) {
    return response.used === true || response.response.bodyUsed === true;
}

export function nativeResponseHasBody(response) {
    const body = response.response.body;
    return body !== null;
}

export function nativeResponseClone(response) {
    return wrapResponse(response.response.clone(), response.redirected);
}

export async function nativeResponseReadAll(response) {
    return readAllFrom(response);
}

export async function nativeResponseReadChunk(response) {
    beginBody(response, "chunk");
    const result = await readChunkFrom(response);
    if (result.done) return { done: true, value: null };
    return { done: false, value: result.value };
}

export function nativeResponseTakeSequence(response) {
    beginBody(response, "stream");
    return new ByteCursor(bodyIterable(response));
}

export function nativeResponseCancel(response) {
    cancelWrapper(response, "");
}
