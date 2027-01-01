import {
    code as textCode,
    next,
    previous as textPrevious,
    byteCount,
    end as textEnd,
    find,
    fromBytes,
    isEmpty,
    slice,
    split,
    start as textStart,
    toBytes,
    toLowercase,
} from "../text";
import { Copy } from "lang:capabilities";

// Syntax shared by HTTP messages and the names and trimming of Fetch fields.
import { hexValue } from "../text/hex";
import { token } from "./token";

export { token } from "./token";

export function trimOWS(value: string): string {
    let start = value.textStart();
    while ((value.textCode(start) ?? 0) === 32 || (value.textCode(start) ?? 0) === 9) {
        start = value.next(start) ?? value.textEnd();
    }
    let end = value.textEnd();
    while (start.compare(end) !== 0) {
        const previous = value.textPrevious(end) ?? start;
        if ((value.textCode(previous) ?? 0) !== 32 && (value.textCode(previous) ?? 0) !== 9) {
            break;
        }
        end = previous;
    }
    return value.slice(start, end);
}

function checkToken(text: string): void {
    if (text.isEmpty()) {
        throw new Error("HPE_INVALID_HEADER_TOKEN: Empty token");
    }
    for (const code of text) {
        if (!token(code.code)) {
            throw new Error("HPE_INVALID_HEADER_TOKEN: Invalid token");
        }
    }
}

function checkText(text: string): void {
    for (const code of text) {
        if ((code.code < 32 && code.code !== 9) || code.code === 127 || code.code > 255) {
            throw new Error("HPE_INVALID_HEADER_TOKEN: Invalid field value");
        }
    }
}

export class Header implements Copy {
    readonly name: string;
    readonly value: string;

    constructor(name: string, value: string) {
        checkToken(name);
        checkText(value);
        this.name = name;
        this.value = trimOWS(value);
    }
}

export function checkTrailer(name: string): void {
    const key = name.toLowercase();
    if (
        key === "transfer-encoding" ||
        key === "content-length" ||
        key === "connection" ||
        key === "trailer" ||
        key === "host" ||
        key === "upgrade"
    ) {
        throw new Error("HPE_INVALID_HEADER_TOKEN: Invalid trailer");
    }
}

export function field(name: string | null, value: string, trailer: boolean): Header {
    if (name === null) {
        throw new Error("HPE_INVALID_HEADER_TOKEN: Missing colon");
    }
    if (trailer) {
        checkTrailer(name);
    }
    return new Header(name, value);
}

function verifyVersion(version: string): void {
    if (version !== "HTTP/1.1" && version !== "HTTP/1.0") {
        throw new Error("HPE_INVALID_VERSION: Expected HTTP/1.0 or HTTP/1.1");
    }
}

function checkRequest(method: string, target: string, version: string): void {
    checkToken(method);
    if (target.isEmpty()) {
        throw new Error("HPE_INVALID_URL: Empty target");
    }
    for (const code of target) {
        if (code.code <= 32 || code.code >= 127) {
            throw new Error("HPE_INVALID_URL: Invalid target");
        }
    }
    verifyVersion(version);
}

export function requestLine(method: string, target: string, version: string): string {
    checkRequest(method, target, version);
    return method + " " + target + " " + version;
}

function checkStatus(status: uint32, reason: string, version: string): void {
    verifyVersion(version);
    if (status < 100 || status > 999) {
        throw new Error("HPE_INVALID_STATUS: Expected three digits");
    }
    checkText(reason);
}

export function statusLine(status: uint32, reason: string, version: string): string {
    checkStatus(status, reason, version);
    return `${version} ${status} ${reason}`;
}

function statusCode(value: string): uint32 {
    if (value.byteCount() !== 3) {
        throw new Error("HPE_INVALID_STATUS: Expected three digits");
    }
    let result: uint32 = 0;
    for (const c of value) {
        if (c.code < 48 || c.code > 57) {
            throw new Error("HPE_INVALID_STATUS: Expected three digits");
        }
        result = result * 10 + (c.code - 48);
    }
    return result;
}

export class Head {
    readonly method: string;
    readonly target: string;
    readonly version: string;
    readonly status: uint32;
    readonly reason: string;
    readonly headers: Header[];
    readonly format: Format;

    constructor(line: string, response: boolean, fields: owned<Header[]>) {
        const a = line.find(" ");
        if (a === null) {
            throw new Error("HPE_INVALID_CONSTANT: Incomplete start line");
        }
        const first = line.slice(line.textStart(), a);
        const tail = line.slice(line.next(a) ?? line.textEnd());
        const b = tail.find(" ");
        if (!response && b === null) {
            throw new Error("HPE_INVALID_CONSTANT: Incomplete start line");
        }
        const second = b === null ? tail : tail.slice(tail.textStart(), b);
        const last = b === null ? "" : tail.slice(tail.next(b) ?? tail.textEnd());
        this.method = response ? "" : first;
        this.target = response ? "" : second;
        this.version = response ? first : last;
        this.status = response ? statusCode(second) : 0;
        this.reason = response ? last : "";
        if (response) {
            checkStatus(this.status, this.reason, this.version);
        } else {
            checkRequest(this.method, this.target, this.version);
        }
        this.format = new Format(fields);
        this.headers = move(fields);
    }
}

const largest: uint64 = 0xffff_ffff_ffff_ffff;

function extend(current: uint64, digit: uint64, base: uint64): uint64 {
    if (current > (largest - digit) / base) {
        throw new Error("HPE_INVALID_CONTENT_LENGTH: Length overflow");
    }
    return current * base + digit;
}

function contentLength(text: string): uint64 {
    if (text.isEmpty()) {
        throw new Error("HPE_INVALID_CONTENT_LENGTH: Empty length");
    }
    let length: uint64 = 0;
    for (const code of text) {
        if (code.code < 48 || code.code > 57) {
            throw new Error("HPE_INVALID_CONTENT_LENGTH: Invalid length");
        }
        length = extend(length, uint64(code.code - 48), 10);
    }
    return length;
}

// Transfer coding parameters and chunk extensions both allow quoted separators.
class Parameters {
    readonly bytes: uint8[];
    at: uint32;

    constructor(text: string) {
        this.bytes = text.toBytes();
        this.at = 0;
    }

    here(): uint8 {
        return this.at === this.bytes.len() ? 0 : this.bytes[this.at];
    }

    spaces(this: mut<Parameters>): void {
        while (this.here() === 32 || this.here() === 9) {
            this.at += 1;
        }
    }

    word(this: mut<Parameters>): string {
        const start = this.at;
        while (token(uint32(this.here()))) {
            this.at += 1;
        }
        if (this.at === start) {
            throw new Error("HPE_INVALID_HEADER_TOKEN: Expected token");
        }
        return fromBytes(this.bytes.slice(start, this.at)) ?? "";
    }

    value(this: mut<Parameters>): void {
        this.spaces();
        if (this.here() !== 34) {
            this.word();
            return;
        }
        this.at += 1;
        while (this.here() !== 34) {
            if (this.here() === 92) {
                this.at += 1;
            }
            if (this.here() === 0) {
                throw new Error("HPE_INVALID_HEADER_TOKEN: Unterminated quoted value");
            }
            this.at += 1;
        }
        this.at += 1;
    }

    parameters(this: mut<Parameters>, optional: boolean): void {
        while (true) {
            this.spaces();
            if (this.here() !== 59) {
                return;
            }
            this.at += 1;
            this.spaces();
            this.word();
            this.spaces();
            if (this.here() === 61) {
                this.at += 1;
                this.value();
            } else if (!optional) {
                throw new Error("HPE_INVALID_TRANSFER_ENCODING: Missing parameter value");
            }
        }
    }
}

export function chunkSize(text: string): uint64 {
    let cursor = new Parameters(text);
    let length: uint64 = 0;
    while (true) {
        const digit = hexValue(uint32(cursor.here()));
        if (digit < 0) {
            break;
        }
        length = extend(length, uint64(digit), 16);
        cursor.at += 1;
    }
    if (cursor.at === 0) {
        throw new Error("HPE_INVALID_CHUNK_SIZE: Missing length");
    }
    cursor.parameters(true);
    if (cursor.here() !== 0) {
        throw new Error("HPE_INVALID_CHUNK_SIZE: Invalid extension");
    }
    return length;
}

export class Format {
    length: uint64 | null;
    transfer: boolean;
    chunked: boolean;
    keep: boolean;
    upgrade: boolean;
    close: boolean;
    host: boolean;
    offered: boolean;
    expect: string | null;
    date: boolean;
    connection: boolean;
    keepAlive: boolean;

    constructor(fields: Header[]) {
        this.length = null;
        this.transfer = false;
        this.chunked = false;
        this.keep = false;
        this.upgrade = false;
        this.close = false;
        this.host = false;
        this.offered = false;
        this.expect = null;
        this.date = false;
        this.connection = false;
        this.keepAlive = false;
        for (const header of fields) {
            const name = header.name.toLowercase();
            if (name === "content-length") {
                if (this.length !== null) {
                    throw new Error("HPE_UNEXPECTED_CONTENT_LENGTH: Duplicate length");
                }
                this.length = contentLength(header.value);
            } else if (name === "transfer-encoding") {
                this.encodings(header.value);
            } else if (name === "host") {
                this.host = true;
            } else if (name === "upgrade") {
                this.offered = true;
            } else if (name === "expect") {
                this.expect = this.expect === null ? header.value : (this.expect ?? "") + ", " + header.value;
            } else if (name === "date") {
                this.date = true;
            } else if (name === "keep-alive") {
                this.keepAlive = true;
            } else if (name === "connection") {
                this.connection = true;
                for (const part of header.value.toLowercase().split(",")) {
                    const item = trimOWS(part);
                    if (item === "keep-alive") {
                        this.keep = true;
                    }
                    if (item === "upgrade") {
                        this.upgrade = true;
                    }
                    if (item === "close") {
                        this.close = true;
                    }
                }
            }
        }
        if (this.length !== null && this.transfer) {
            throw new Error("HPE_UNEXPECTED_CONTENT_LENGTH: Both length and transfer coding");
        }
    }

    private encodings(this: mut<Format>, text: string): void {
        this.transfer = true;
        let cursor = new Parameters(text);
        while (true) {
            if (this.chunked) {
                throw new Error("HPE_INVALID_TRANSFER_ENCODING: Coding after chunked");
            }
            cursor.spaces();
            this.chunked = cursor.word().toLowercase() === "chunked";
            cursor.spaces();
            if (this.chunked && cursor.here() === 59) {
                throw new Error("HPE_INVALID_TRANSFER_ENCODING: Parameter on chunked");
            }
            cursor.parameters(false);
            if (cursor.here() === 0) {
                return;
            }
            if (cursor.here() !== 44) {
                throw new Error("HPE_INVALID_TRANSFER_ENCODING: Expected comma");
            }
            cursor.at += 1;
        }
    }
}
