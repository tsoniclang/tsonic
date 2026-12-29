import { isEmpty, toBytes } from "common:text";
import { Clone } from "lang:capabilities";
import { int64From } from "common:numbers/exact";
import {
    HostHeaderRecord,
    ReceivedHeader_Object,
    nativeBlobCreateBytes,
    nativeBlobReadBytes,
    nativeBlobSize as jsNativeBlobSize,
    nativeBlobSlice as jsNativeBlobSlice,
    nativeBlobStream,
    nativeHeadersEntries as jsNativeHeadersEntries,
    nativeHeadersFromPairs as jsNativeHeadersFromPairs,
} from "./entities-host.js";
// Owns Headers, Blob and File over their minimal native operations.
import type { NativeReadableStream } from "../streams/handles";
import { FetchInput } from "./handles";
import { ReadableStream } from "../streams";
import { NativeBlob, NativeHeaders } from "./handles";
import { HeaderEntry, HeaderPair } from "./model";
import { decodeUtf8, normalizeMediaType, sliceBounds } from "./validation";

export type HeaderRecord = { name: string; value: string };

function nativeHeadersFromPairs(pairs: HeaderRecord[]): NativeHeaders {
    return jsNativeHeadersFromPairs(sendHeaderRecordList(pairs));
}

function nativeHeadersEntries(headers: NativeHeaders): HeaderRecord[] {
    return readHeaderRecordList(jsNativeHeadersEntries(headers));
}

function nativeBlobSize(blob: NativeBlob): int64 {
    return int64From(jsNativeBlobSize(blob));
}

function nativeBlobSlice(blob: NativeBlob, start: int64, end: int64, mediaType: string): NativeBlob {
    return jsNativeBlobSlice(blob, `${start}`, `${end}`, mediaType);
}

export function recordsOf(headers: Headers): HeaderRecord[] {
    const entries = headers.entries();
    let records: HeaderRecord[] = [];
    for (const entry of entries) {
        records.push({ name: entry.name, value: entry.value });
    }
    return move(records);
}

export function headersFromRecords(records: HeaderRecord[]): Headers {
    let pairs: HeaderPair[] = [];
    for (const record of records) {
        pairs.push(new HeaderPair(record.name, record.value));
    }
    return new Headers(pairs);
}

function invalidHeader(message: string): Error {
    return new Error("ERR_INVALID_ARG_VALUE: " + (message.isEmpty() ? "Invalid header" : message));
}

export class Headers implements Clone {
    private readonly handle: NativeHeaders;

    constructor() {
        this.handle = new NativeHeaders();
    }

    constructor(pairs: Slice<HeaderPair>) {
        let records: HeaderRecord[] = [];
        for (const pair of pairs) {
            records.push({ name: pair.name, value: pair.value });
        }
        this.handle = nativeHeadersFromPairs(records);
    }

    constructor(init: Headers) {
        this.handle = new NativeHeaders(init.handle);
    }

    append(this: mut<Headers>, name: string, value: string): void {
        try {
            this.handle.append(name, value);
        } catch (error) {
            throw invalidHeader(error.message);
        }
    }

    set(this: mut<Headers>, name: string, value: string): void {
        try {
            this.handle.set(name, value);
        } catch (error) {
            throw invalidHeader(error.message);
        }
    }

    get(name: string): string | null {
        try {
            return this.handle.get(name);
        } catch (error) {
            throw invalidHeader(error.message);
        }
    }

    getSetCookie(): string[] {
        return this.handle.getSetCookie();
    }

    has(name: string): boolean {
        try {
            return this.handle.has(name);
        } catch (error) {
            throw invalidHeader(error.message);
        }
    }

    delete(this: mut<Headers>, name: string): void {
        try {
            this.handle.delete(name);
        } catch (error) {
            throw invalidHeader(error.message);
        }
    }

    entries(): HeaderEntry[] {
        const records = nativeHeadersEntries(this.handle);
        let result: HeaderEntry[] = [];
        for (const record of records) {
            result.push(new HeaderEntry(record.name, record.value));
        }
        return move(result);
    }

    keys(): string[] {
        const entries = this.entries();
        let result: string[] = [];
        for (const entry of entries) {
            result.push(entry.name);
        }
        return move(result);
    }

    values(): string[] {
        const entries = this.entries();
        let result: string[] = [];
        for (const entry of entries) {
            result.push(entry.value);
        }
        return move(result);
    }

    count(): uint32 {
        let total: uint32 = 0;
        for (const entry of this.entries()) {
            total += 1;
        }
        return total;
    }

    forEach(callback: (entry: HeaderEntry) => void): void {
        for (const entry of this.entries()) {
            callback(entry);
        }
    }
}

export class Blob implements Clone {
    private readonly handle: NativeBlob;
    readonly size: int64;
    readonly type: string;

    constructor(data: Slice<uint8>, mediaType: string) {
        const type = normalizeMediaType(mediaType);
        const handle = nativeBlobCreateBytes(data, type);
        this.handle = handle;
        this.size = nativeBlobSize(handle);
        this.type = handle.type();
    }

    constructor(text: string, mediaType: string) {
        const bytes = text.toBytes();
        const type = normalizeMediaType(mediaType);
        const handle = nativeBlobCreateBytes(bytes, type);
        this.handle = handle;
        this.size = nativeBlobSize(handle);
        this.type = handle.type();
    }

    constructor(handle: NativeBlob) {
        this.handle = handle;
        this.size = nativeBlobSize(handle);
        this.type = handle.type();
    }

    async bytes(): Task<uint8[]> {
        return nativeBlobReadBytes(this.handle);
    }

    async text(): Task<string> {
        const data = nativeBlobReadBytes(this.handle);
        return decodeUtf8(data);
    }

    stream(): ReadableStream {
        return new ReadableStream(nativeBlobStream(this.handle));
    }

    slice(start: int64): Blob {
        const span = sliceBounds(this.size, start, null);
        return new Blob(nativeBlobSlice(this.handle, span.start, span.end, ""));
    }

    slice(start: int64, end: int64): Blob {
        const span = sliceBounds(this.size, start, end);
        return new Blob(nativeBlobSlice(this.handle, span.start, span.end, ""));
    }

    slice(start: int64, end: int64, mediaType: string): Blob {
        const span = sliceBounds(this.size, start, end);
        return new Blob(nativeBlobSlice(this.handle, span.start, span.end, normalizeMediaType(mediaType)));
    }

    prepare(target: mut<FetchInput<NativeBlob>>): void {
        target.value = this.handle;
    }
}

export class File implements Clone {
    private readonly handle: NativeBlob;
    readonly name: string;
    readonly lastModified: int64;
    readonly size: int64;
    readonly type: string;

    constructor(data: Slice<uint8>, name: string, mediaType: string, lastModified: int64) {
        const type = normalizeMediaType(mediaType);
        const handle = nativeBlobCreateBytes(data, type);
        this.handle = handle;
        this.name = name;
        this.lastModified = lastModified;
        this.size = nativeBlobSize(handle);
        this.type = handle.type();
    }

    async bytes(): Task<uint8[]> {
        return nativeBlobReadBytes(this.handle);
    }

    async text(): Task<string> {
        const data = nativeBlobReadBytes(this.handle);
        return decodeUtf8(data);
    }

    stream(): ReadableStream {
        return new ReadableStream(nativeBlobStream(this.handle));
    }

    slice(start: int64): Blob {
        const span = sliceBounds(this.size, start, null);
        return this.blobSlice(span.start, span.end, "");
    }

    slice(start: int64, end: int64): Blob {
        const span = sliceBounds(this.size, start, end);
        return this.blobSlice(span.start, span.end, "");
    }

    slice(start: int64, end: int64, mediaType: string): Blob {
        const span = sliceBounds(this.size, start, end);
        return this.blobSlice(span.start, span.end, normalizeMediaType(mediaType));
    }

    private blobSlice(start: int64, end: int64, mediaType: string): Blob {
        return new Blob(nativeBlobSlice(this.handle, start, end, mediaType));
    }

    blob(): Blob {
        return new Blob(this.handle);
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
