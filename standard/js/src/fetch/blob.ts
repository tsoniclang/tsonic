import { ReadableStream } from "../streams";
import { FetchInput } from "./handles";
import { decodeUtf8, encodeUtf8, normalizeMediaType, sliceBounds } from "./validation";

declare class NativeBlob implements ImplicitlyCopyable {
    private constructor();
}

declare function storeBytes(data: owned<uint8[]>, media: string): NativeBlob;
declare function byteRange(blob: NativeBlob, start: int64, end: int64, media: string): NativeBlob;
declare function readBytes(blob: NativeBlob): uint8[];
declare function byteCount(blob: NativeBlob): int64;
declare function mediaTypeOf(blob: NativeBlob): string;

async function* chunks(handle: owned<NativeBlob>): AsyncSequence<uint8[]> {
    if (byteCount(handle) !== 0) yield readBytes(handle);
}

export class Blob implements ImplicitlyCopyable {
    private readonly handle: NativeBlob;
    readonly size: int64;
    readonly type: string;

    constructor(data: Slice<uint8>, mediaType: string) {
        this.type = normalizeMediaType(mediaType);
        this.size = int64(data.count);
        this.handle = storeBytes([...data], this.type);
    }

    constructor(text: string, mediaType: string) {
        const data = encodeUtf8(text);
        this.type = normalizeMediaType(mediaType);
        this.size = int64(data.count);
        this.handle = storeBytes(move(data), this.type);
    }

    constructor(handle: NativeBlob) {
        this.handle = handle;
        this.size = byteCount(handle);
        this.type = mediaTypeOf(handle);
    }

    async bytes(): Task<uint8[]> { return readBytes(this.handle); }
    async text(): Task<string> { return decodeUtf8(readBytes(this.handle)); }
    stream(): ReadableStream { return ReadableStream.from(chunks(this.handle)); }

    slice(start: int64): Blob { return this.slice(start, this.size, ""); }
    slice(start: int64, end: int64): Blob { return this.slice(start, end, ""); }
    slice(start: int64, end: int64, mediaType: string): Blob {
        const range = sliceBounds(this.size, start, end);
        return new Blob(byteRange(this.handle, range.start, range.end, normalizeMediaType(mediaType)));
    }

    prepare(target: mut<FetchInput<NativeBlob>>): void { target.value = this.handle; }
}

export function blobFromBytes(data: owned<uint8[]>, media: string): Blob {
    return new Blob(storeBytes(move(data), normalizeMediaType(media)));
}

export function bytesOf(blob: Blob): uint8[] {
    let slot = new FetchInput<NativeBlob>();
    blob.prepare(slot);
    return readBytes(slot.get());
}

export class File implements ImplicitlyCopyable {
    private readonly data: Blob;
    readonly name: string;
    readonly lastModified: int64;
    readonly size: int64;
    readonly type: string;

    constructor(data: Slice<uint8>, name: string, mediaType: string, lastModified: int64) {
        this.data = new Blob(data, mediaType);
        this.name = name;
        this.lastModified = lastModified;
        this.size = this.data.size;
        this.type = this.data.type;
    }

    bytes(): Task<uint8[]> { return this.data.bytes(); }
    text(): Task<string> { return this.data.text(); }
    stream(): ReadableStream { return this.data.stream(); }
    slice(start: int64): Blob { return this.data.slice(start); }
    slice(start: int64, end: int64): Blob { return this.data.slice(start, end); }
    slice(start: int64, end: int64, mediaType: string): Blob { return this.data.slice(start, end, mediaType); }
    blob(): Blob { return this.data; }
    prepare(target: mut<FetchInput<NativeBlob>>): void { this.data.prepare(target); }
}
