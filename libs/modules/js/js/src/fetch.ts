import { Clone } from "lang:capabilities";
import { nativeFetch } from "./fetch/host.js";
// Owns fetch and passes on the fetch family public declarations.
import { FetchInput } from "./fetch/handles";
import type { AbortSignal } from "./abort";
import type { URL } from "./url";
import type { NativeFetchGuard, NativeRequest, NativeResponse } from "./fetch/handles";
import type { RequestInit } from "./fetch/model";
import { Request, createNativeRequest } from "./fetch/request";
import { Response } from "./fetch/response";
import { BodyHold, createFetchGuard } from "./fetch/body";
import { abortMessage } from "./fetch/validation";

export { Headers, Blob, File } from "./fetch/entities";
export { FormData } from "./fetch/formdata";
export { Request } from "./fetch/request";
export { Response } from "./fetch/response";
export { HeaderEntry, HeaderPair, FormDataEntry, RequestInit, ResponseInit } from "./fetch/model";

class PreparedFetch implements Clone {
    readonly request: NativeRequest;
    readonly signal: AbortSignal | null;

    constructor(request: NativeRequest, signal: AbortSignal | null) {
        this.request = request;
        this.signal = signal.clone();
    }
}

function prepareString(input: string, init: RequestInit | null): PreparedFetch {
    const request = createNativeRequest(null, input, init);
    if (init === null) {
        return new PreparedFetch(request, null);
    }
    return new PreparedFetch(request, init.signal);
}

function prepareRequest(base: Request, init: RequestInit | null): PreparedFetch {
    let target = new FetchInput<NativeRequest>();
    base.prepare(target);
    const baseHandle = target.get();
    if (init === null) {
        return new PreparedFetch(baseHandle, base.signal);
    }
    const handle = createNativeRequest(baseHandle, "", init);
    if (init.signal !== null) {
        return new PreparedFetch(handle, init.signal);
    }
    return new PreparedFetch(handle, base.signal);
}

async function fetchPrepared(request: NativeRequest, signal: AbortSignal | null): Task<Response> {
    const guard = createFetchGuard();
    if (signal !== null && signal.aborted()) {
        throw new Error(abortMessage(signal));
    }
    const hold = new BodyHold(guard, signal);
    const response = await nativeFetch(request, guard);
    return new Response(response, move(hold));
}

export async function fetch(input: string): Task<Response> {
    const prepared = prepareString(input, null);
    return await fetchPrepared(prepared.request, prepared.signal);
}

export async function fetch(input: string, init: owned<RequestInit>): Task<Response> {
    const prepared = prepareString(input, init);
    return await fetchPrepared(prepared.request, prepared.signal);
}

export async function fetch(input: URL): Task<Response> {
    const prepared = prepareString(input.href(), null);
    return await fetchPrepared(prepared.request, prepared.signal);
}

export async function fetch(input: URL, init: owned<RequestInit>): Task<Response> {
    const prepared = prepareString(input.href(), init);
    return await fetchPrepared(prepared.request, prepared.signal);
}

export async function fetch(input: Request): Task<Response> {
    const prepared = prepareRequest(input, null);
    return await fetchPrepared(prepared.request, prepared.signal);
}

export async function fetch(input: Request, init: owned<RequestInit>): Task<Response> {
    const prepared = prepareRequest(input, init);
    return await fetchPrepared(prepared.request, prepared.signal);
}
