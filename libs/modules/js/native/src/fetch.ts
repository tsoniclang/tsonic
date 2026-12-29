import { URL } from "./url";
import { Request, RequestHead, prepare } from "./fetch/request";
import { Response } from "./fetch/response";
import type { RequestInit } from "./fetch/model";
import { send } from "./fetch/client";

export { Headers, Blob, File } from "./fetch/entities";
export { FormData } from "./fetch/formdata";
export { HeaderEntry, HeaderPair, FormDataEntry, RequestInit, ResponseInit } from "./fetch/model";
export { Response } from "./fetch/response";
export { Request } from "./fetch/request";

export async function fetch(input: string): Task<Response> {
    return await send(new RequestHead(input, null, null, null));
}

export async function fetch(input: string, init: owned<RequestInit>): Task<Response> {
    return await send(prepare(input, null, move(init)));
}

export async function fetch(input: URL): Task<Response> {
    return await send(new RequestHead(input.href(), null, null, null));
}

export async function fetch(input: URL, init: owned<RequestInit>): Task<Response> {
    return await send(prepare(input.href(), null, move(init)));
}

export async function fetch(input: Request): Task<Response> {
    return await send(new RequestHead(input));
}

export async function fetch(input: Request, init: owned<RequestInit>): Task<Response> {
    return await send(prepare(input.url, input, move(init)));
}
