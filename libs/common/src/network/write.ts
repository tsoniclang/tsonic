import { byteCount, characterCount, join, toBytes, toLowercase } from "../text";
import { AsyncSequence } from "lang:sequences";
import { Header, Format, requestLine, statusLine, checkTrailer } from "./headers";
import { headLimit, fieldLimit, checkSize } from "./framing";
import { Connection } from "./connection";
import { hexDigit } from "../text/hex";

class HeadText {
    private parts: string[];
    private size: uint32;
    private count: uint32;

    constructor(line: string, fields: uint32) {
        checkSize(line.byteCount(), headLimit * 2);
        let parts: string[] = [];
        parts.reserve(3 + 4 * (5 + (fields > fieldLimit ? fieldLimit : fields)));
        parts.push(line);
        parts.push("\r\n");
        this.parts = move(parts);
        this.size = line.byteCount() + 2;
        this.count = 0;
    }

    field(this: mut<HeadText>, name: string, value: string): void {
        this.count += 1;
        checkSize(this.count, fieldLimit);
        // A Latin-1 character takes at most two UTF-8 bytes. Check the exact wire size at the end.
        checkSize(name.byteCount(), headLimit);
        checkSize(value.byteCount(), headLimit * 2);
        this.size += name.byteCount() + value.byteCount() + 4;
        checkSize(this.size, headLimit * 2);
        this.parts.push(name);
        this.parts.push(": ");
        this.parts.push(value);
        this.parts.push("\r\n");
    }

    bytes(this: mut<HeadText>): uint8[] {
        this.parts.push("\r\n");
        const text = this.parts.join("");
        const length = text.characterCount();
        checkSize(length, headLimit);
        if (length === text.byteCount()) {
            return text.toBytes();
        }
        let bytes: uint8[] = [];
        bytes.reserve(length);
        for (const code of text) {
            bytes.push(uint8(code.code));
        }
        return move(bytes);
    }
}

export class Reply {
    readonly legacy: boolean;
    readonly date: string | null;
    readonly keep: boolean;
    readonly timeout: uint32;
    readonly size: uint32 | null;

    constructor(legacy: boolean, date: string | null, keep: boolean, timeout: uint32, size: uint32 | null) {
        this.legacy = legacy;
        this.date = date;
        this.keep = keep;
        this.timeout = timeout;
        this.size = size;
    }
}

function headBytes(line: string, fields: Header[], format: Format, reply: Reply | null, chunked: boolean): uint8[] {
    let head = new HeadText(line, fields.len());
    for (const entry of fields) {
        if (reply !== null && !reply.keep && entry.name.toLowercase() === "connection") {
            continue;
        }
        head.field(entry.name, entry.value);
    }
    if (reply !== null) {
        if (reply.size !== null && format.length === null && !format.transfer) {
            head.field("content-length", `${reply.size ?? 0}`);
        }
        if (reply.date !== null) {
            if (!format.date) {
                head.field("date", reply.date);
            }
            if (!reply.keep) {
                head.field("connection", "close");
            } else if (!format.connection) {
                head.field("connection", "keep-alive");
                if (reply.timeout > 0 && !format.keepAlive) {
                    head.field("keep-alive", `timeout=${reply.timeout / 1000}`);
                }
            }
        }
    }
    if (chunked && !format.chunked) {
        head.field("Transfer-Encoding", "chunked");
    }
    return head.bytes();
}

export class Output {
    readonly head: uint8[];
    readonly chunked: boolean;
    readonly length: uint64 | null;
    readonly persistent: boolean;

    constructor(line: string, headers: Header[], stream: boolean, reply: Reply | null) {
        const format = new Format(headers);
        if (format.transfer && !format.chunked) {
            throw new Error("HPE_INVALID_TRANSFER_ENCODING: Expected final chunked coding");
        }
        let length = format.length;
        if (reply === null && !stream && length !== null && length !== 0) {
            throw new Error("ERR_HTTP_CONTENT_LENGTH_MISMATCH: Missing body");
        }
        if (reply !== null && reply.size !== null && length === null && !format.transfer) {
            length = uint64(reply.size ?? 0);
        }
        const legacy = reply !== null && reply.legacy;
        this.chunked = !legacy && (format.chunked || (stream && length === null));
        this.length = reply === null || stream ? length : null;
        this.persistent = (reply === null || reply.keep) && !format.close && !(legacy && stream && length === null);
        this.head = headBytes(line, headers, format, reply, this.chunked);
    }
}

export function outgoing(method: string, target: string, headers: owned<Header[]>, stream: boolean): Output {
    return new Output(requestLine(method, target, "HTTP/1.1"), headers, stream, null);
}

export function answer(
    status: uint32,
    reason: string,
    headers: owned<Header[]>,
    stream: boolean,
    reply: Reply,
): Output {
    return new Output(statusLine(status, reason, "HTTP/1.1"), headers, stream, reply);
}

function chunk(bytes: Slice<uint8>): uint8[] {
    // The size of a nonempty list fits in eight hex digits.
    let prefix: uint8[10] = [0, 0, 0, 0, 0, 0, 0, 0, 13, 10];
    let start: uint32 = 8;
    let value = bytes.len();
    while (value > 0) {
        start -= 1;
        prefix[start] = hexDigit(value % 16);
        value = value / 16;
    }
    return [...prefix.slice(start), ...bytes, 13, 10];
}

export class Payload {
    private readonly chunked: boolean;
    private readonly bounded: boolean;
    private remaining: uint64;
    private ended: boolean;

    constructor(chunked: boolean, length: uint64 | null) {
        this.chunked = chunked;
        this.bounded = length !== null;
        this.remaining = length ?? 0;
        this.ended = false;
    }

    piece(this: mut<Payload>, bytes: owned<uint8[]>): uint8[] {
        if (this.ended) {
            throw new Error("ERR_STREAM_WRITE_AFTER_END: HTTP output ended");
        }
        if (this.bounded) {
            if (this.remaining < uint64(bytes.len())) {
                throw new Error("ERR_HTTP_CONTENT_LENGTH_MISMATCH: Too many bytes");
            }
            this.remaining -= uint64(bytes.len());
        }
        if (bytes.len() > 0 && this.chunked) {
            return chunk(bytes);
        }
        return move(bytes);
    }

    end(this: mut<Payload>, trailers: Header[]): uint8[] {
        if (this.ended) {
            throw new Error("ERR_STREAM_WRITE_AFTER_END: HTTP output ended");
        }
        this.ended = true;
        if (this.remaining !== 0) {
            throw new Error("ERR_HTTP_CONTENT_LENGTH_MISMATCH: Too few bytes");
        }
        if (!this.chunked) {
            return [];
        }
        for (const entry of trailers) {
            checkTrailer(entry.name);
        }
        return headBytes("0", trailers, new Format(trailers), null, false);
    }
}

export async function send(
    connection: owned<Connection>,
    source: owned<AsyncSequence<uint8[]> | null>,
    chunked: boolean,
    length: uint64 | null,
): Task<void> {
    let payload = new Payload(chunked, length);
    if (source !== null) {
        for await (const bytes of move(source)) {
            if (bytes.len() > 0) {
                await connection.upload(payload.piece(move(bytes)));
            }
        }
    }
    const tail = payload.end([]);
    if (tail.len() > 0) {
        await connection.upload(move(tail));
    }
}
