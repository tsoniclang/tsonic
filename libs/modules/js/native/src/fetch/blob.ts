import { toBytes } from "common:text";
import { Rc } from "common:rc";
import { Clone } from "lang:capabilities";
import { AsyncSequence } from "lang:sequences";
import { ReadableStream } from "../streams";
import { FetchInput } from "./handles";
import { decodeUtf8, normalizeMediaType, sliceBounds } from "./validation";

class ByteRange implements Clone {
    private readonly data: Rc<uint8[]>;
    readonly start: uint32;
    readonly end: uint32;

    constructor(bytes: owned<uint8[]>) {
        this.start = 0;
        this.end = bytes.len();
        this.data = new Rc<uint8[]>(move(bytes));
    }

    constructor(parent: ByteRange, start: int64, end: int64) {
        const range = sliceBounds(int64(parent.end - parent.start), start, end);
        this.start = parent.start + uint32(range.start);
        this.end = parent.start + uint32(range.end);
        this.data = parent.data.clone();
    }

    bytes(): uint8[] {
        return [...this.data.value.slice(this.start, this.end)];
    }
}

async function* chunks(range: owned<ByteRange>): AsyncSequence<uint8[]> {
    if (range.start !== range.end) {
        yield range.bytes();
    }
}

export class Blob implements Clone {
    private readonly range: ByteRange;
    readonly size: int64;
    readonly type: string;

    constructor(data: Slice<uint8>, mediaType: string) {
        this.type = normalizeMediaType(mediaType);
        this.size = int64(data.len());
        this.range = new ByteRange([...data]);
    }

    constructor(text: string, mediaType: string) {
        const data = text.toBytes();
        this.type = normalizeMediaType(mediaType);
        this.size = int64(data.len());
        this.range = new ByteRange(move(data));
    }

    constructor(range: owned<ByteRange>, mediaType: string) {
        this.type = normalizeMediaType(mediaType);
        this.size = int64(range.end - range.start);
        this.range = move(range);
    }

    async bytes(): Task<uint8[]> {
        return this.range.bytes();
    }
    async text(): Task<string> {
        return decodeUtf8(this.range.bytes());
    }
    stream(): ReadableStream {
        return ReadableStream.from(chunks(this.range.clone()));
    }

    slice(start: int64): Blob {
        return this.slice(start, this.size, "");
    }
    slice(start: int64, end: int64): Blob {
        return this.slice(start, end, "");
    }
    slice(start: int64, end: int64, mediaType: string): Blob {
        return new Blob(new ByteRange(this.range, start, end), mediaType);
    }

    prepare(target: mut<FetchInput<ByteRange>>): void {
        target.value = this.range.clone();
    }
}

export function blobFromBytes(data: owned<uint8[]>, media: string): Blob {
    return new Blob(new ByteRange(move(data)), media);
}

export function bytesOf(blob: Blob): uint8[] {
    let slot = new FetchInput<ByteRange>();
    blob.prepare(slot);
    return slot.get().bytes();
}

export class File implements Clone {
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

    bytes(): Task<uint8[]> {
        return this.data.bytes();
    }
    text(): Task<string> {
        return this.data.text();
    }
    stream(): ReadableStream {
        return this.data.stream();
    }
    slice(start: int64): Blob {
        return this.data.slice(start);
    }
    slice(start: int64, end: int64): Blob {
        return this.data.slice(start, end);
    }
    slice(start: int64, end: int64, mediaType: string): Blob {
        return this.data.slice(start, end, mediaType);
    }
    blob(): Blob {
        return this.data.clone();
    }
}
