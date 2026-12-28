// Owns the plain value classes used by the fetch family.
import type { AbortSignal } from "../abort";
import type { ReadableStream } from "../streams";
import type { Blob, Headers } from "./entities";
import type { FormData } from "./formdata";

export class HeaderPair {
    readonly name: string;
    readonly value: string;

    constructor(name: string, value: string) {
        this.name = name;
        this.value = value;
    }
}

export class HeaderEntry {
    readonly name: string;
    readonly value: string;

    constructor(name: string, value: string) {
        this.name = name;
        this.value = value;
    }
}

export class FormDataEntry {
    readonly name: string;
    readonly text: string | null;
    readonly bytes: uint8[] | null;
    readonly fileName: string | null;

    constructor(
        name: string,
        text: string | null,
        bytes: uint8[] | null,
        fileName: string | null
    ) {
        this.name = name;
        this.text = text;
        this.fileName = fileName;
        if (bytes === null) {
            this.bytes = null;
        } else {
            this.bytes = [...bytes];
        }
    }
}

export class RequestInit {
    method: string | null;
    headers: Headers | null;
    body: string | uint8[] | ReadableStream | FormData | Blob | null;
    redirect: string | null;
    mode: string | null;
    credentials: string | null;
    cache: string | null;
    integrity: string | null;
    keepalive: boolean | null;
    signal: AbortSignal | null;
    referrer: string | null;
    referrerPolicy: string | null;
    duplex: string | null;
    priority: string | null;

    constructor() {
        this.method = null;
        this.headers = null;
        this.body = null;
        this.redirect = null;
        this.mode = null;
        this.credentials = null;
        this.cache = null;
        this.integrity = null;
        this.keepalive = null;
        this.signal = null;
        this.referrer = null;
        this.referrerPolicy = null;
        this.duplex = null;
        this.priority = null;
    }
}

export class ResponseInit {
    status: int32 | null;
    statusText: string | null;
    headers: Headers | null;

    constructor() {
        this.status = null;
        this.statusText = null;
        this.headers = null;
    }
}
