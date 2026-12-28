// Owns Headers, Blob and File over their minimal native operations.
import type { NativeReadableStream } from "../streams/handles";
import { FetchInput } from "./handles";
import { ReadableStream } from "../streams";
import type { NativeBlob, NativeHeaders } from "./handles";
import { HeaderEntry, HeaderPair } from "./model";
import { decodeUtf8, encodeUtf8, normalizeMediaType, sliceBounds } from "./validation";

export type HeaderRecord = { name: string, value: string };

declare function nativeHeadersEmpty(): NativeHeaders;
declare function nativeHeadersFromPairs(pairs: HeaderRecord[]): NativeHeaders;
declare function nativeHeadersClone(headers: NativeHeaders): NativeHeaders;
declare function nativeHeadersAppend(headers: NativeHeaders, name: string, value: string): void;
declare function nativeHeadersSet(headers: NativeHeaders, name: string, value: string): void;
declare function nativeHeadersDelete(headers: NativeHeaders, name: string): void;
declare function nativeHeadersGet(headers: NativeHeaders, name: string): string | null;
declare function nativeHeadersHas(headers: NativeHeaders, name: string): boolean;
declare function nativeHeadersGetSetCookie(headers: NativeHeaders): string[];
declare function nativeHeadersEntries(headers: NativeHeaders): HeaderRecord[];

declare function nativeBlobCreateBytes(data: Slice<uint8>, mediaType: string): NativeBlob;
declare function nativeBlobSize(blob: NativeBlob): int64;
declare function nativeBlobType(blob: NativeBlob): string;
declare function nativeBlobStream(blob: NativeBlob): NativeReadableStream;
declare function nativeBlobReadBytes(blob: NativeBlob): uint8[];
declare function nativeBlobSlice(blob: NativeBlob, start: int64, end: int64, mediaType: string): NativeBlob;

export function recordsOf(headers: Headers): HeaderRecord[] {
    const entries = headers.entries();
    let records: HeaderRecord[] = [];
    for (const entry of entries) {
        records.add({ name: entry.name, value: entry.value });
    }
    return move(records);
}

export function headersFromRecords(records: HeaderRecord[]): Headers {
    let pairs: HeaderPair[] = [];
    for (const record of records) {
        pairs.add(new HeaderPair(record.name, record.value));
    }
    return new Headers(pairs);
}

export class Headers implements Copyable {
    private readonly handle: NativeHeaders;

    constructor() {
        this.handle = nativeHeadersEmpty();
    }

    constructor(pairs: Slice<HeaderPair>) {
        let records: HeaderRecord[] = [];
        for (const pair of pairs) records.add({ name: pair.name, value: pair.value });
        this.handle = nativeHeadersFromPairs(records);
    }

    constructor(init: Headers) {
        this.handle = nativeHeadersClone(init.handle);
    }

    append(this: mut<Headers>, name: string, value: string): void {
        nativeHeadersAppend(this.handle, name, value);
    }

    set(this: mut<Headers>, name: string, value: string): void {
        nativeHeadersSet(this.handle, name, value);
    }

    get(name: string): string | null {
        return nativeHeadersGet(this.handle, name);
    }

    getSetCookie(): string[] {
        return nativeHeadersGetSetCookie(this.handle);
    }

    has(name: string): boolean {
        return nativeHeadersHas(this.handle, name);
    }

    delete(this: mut<Headers>, name: string): void {
        nativeHeadersDelete(this.handle, name);
    }

    entries(): HeaderEntry[] {
        const records = nativeHeadersEntries(this.handle);
        let result: HeaderEntry[] = [];
        for (const record of records) result.add(new HeaderEntry(record.name, record.value));
        return move(result);
    }

    keys(): string[] {
        const entries = this.entries();
        let result: string[] = [];
        for (const entry of entries) result.add(entry.name);
        return move(result);
    }

    values(): string[] {
        const entries = this.entries();
        let result: string[] = [];
        for (const entry of entries) result.add(entry.value);
        return move(result);
    }

    count(): uint32 {
        let total: uint32 = 0;
        for (const entry of this.entries()) total += 1;
        return total;
    }

    forEach(callback: (entry: HeaderEntry) => void): void {
        for (const entry of this.entries()) callback(entry);
    }
}

export class Blob implements ImplicitlyCopyable {
    private readonly handle: NativeBlob;
    readonly size: int64;
    readonly type: string;

    constructor(data: Slice<uint8>, mediaType: string) {
        const type = normalizeMediaType(mediaType);
        const handle = nativeBlobCreateBytes(data, type);
        this.handle = handle;
        this.size = nativeBlobSize(handle);
        this.type = nativeBlobType(handle);
    }

    constructor(text: string, mediaType: string) {
        const bytes = encodeUtf8(text);
        const type = normalizeMediaType(mediaType);
        const handle = nativeBlobCreateBytes(bytes, type);
        this.handle = handle;
        this.size = nativeBlobSize(handle);
        this.type = nativeBlobType(handle);
    }

    constructor(handle: NativeBlob) {
        this.handle = handle;
        this.size = nativeBlobSize(handle);
        this.type = nativeBlobType(handle);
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

export class File implements ImplicitlyCopyable {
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
        this.type = nativeBlobType(handle);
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

    prepare(target: mut<FetchInput<NativeBlob>>): void {
        target.value = this.handle;
    }
}
