import { replace } from "../ownership";
import { fromBytes, isEmpty } from "../text";
import { Header, Head, Format, field, chunkSize } from "./headers";
import { addUtf8 } from "../text/utf8";

export function asciiRun(data: Slice<uint8>, mark: uint8): uint32 {
    let count: uint32 = 0;
    for (const byte of data) {
        if (byte < 32 || byte > 126 || byte === mark) {
            break;
        }
        count += 1;
    }
    return count;
}

export const headLimit: uint32 = 16384;
export const fieldLimit: uint32 = 1000;
export const chunkLineLimit: uint32 = 16384;

const startLine: int32 = 1;
const fields: int32 = 2;
const fixed: int32 = 3;
const unbounded: int32 = 4;
const sizeLine: int32 = 5;
const payload: int32 = 6;
const terminator: int32 = 7;
const trailing: int32 = 8;
const complete: int32 = 9;
const failed: int32 = 10;

export function checkSize(count: uint32, limit: uint32): void {
    if (limit !== 0 && count > limit) {
        throw new Error("HPE_HEADER_OVERFLOW: HTTP header limit exceeded");
    }
}

export class Decoder {
    private readonly response: boolean;
    private readonly method: string;
    private readonly maxFields: uint32;
    private state: int32;
    private input: uint8[];
    private offset: uint32;
    private cr: boolean;
    private used: uint32;
    private line: uint8[];
    private name: string | null;
    private start: string;
    private entries: Header[];
    private remaining: uint64;
    private upgrade: boolean;
    private keep: boolean;

    constructor(response: boolean, method: string, maxFields: uint32) {
        this.response = response;
        this.method = method;
        this.maxFields = maxFields;
        this.state = startLine;
        this.input = [];
        this.offset = 0;
        this.cr = false;
        this.used = 0;
        this.line = [];
        this.name = null;
        this.start = "";
        this.entries = [];
        this.remaining = 0;
        this.upgrade = false;
        this.keep = false;
    }

    private check(): void {
        if (this.state === failed) {
            throw new Error("HPE_CLOSED_CONNECTION: Failed HTTP message");
        }
    }

    done(): boolean {
        return this.state === complete;
    }
    upgraded(): boolean {
        return this.upgrade;
    }
    buffered(): boolean {
        return this.offset < this.input.len();
    }
    reusable(): boolean {
        return this.done() && this.keep && !this.upgrade && !this.buffered();
    }

    put(this: mut<Decoder>, bytes: owned<uint8[]>): void {
        this.check();
        if (this.offset !== this.input.len()) {
            throw new Error("ERR_INVALID_STATE: Pending HTTP input");
        }
        this.input = move(bytes);
        this.offset = 0;
    }

    end(this: mut<Decoder>): void {
        this.check();
        if (this.state === unbounded) {
            this.state = complete;
        }
        if (!this.done()) {
            this.state = failed;
            throw new Error("HPE_INVALID_EOF_STATE: HTTP message ended prematurely");
        }
        this.keep = false;
    }

    private keepRun(this: mut<Decoder>, first: uint32, last: uint32): void {
        for (const byte of this.input.slice(first, last)) {
            this.line.push(byte);
        }
    }

    private text(this: mut<Decoder>, first: uint32, last: uint32): string {
        if (this.line.len() === 0) {
            return fromBytes(this.input.slice(first, last)) ?? "";
        }
        this.keepRun(first, last);
        const result = fromBytes(this.line) ?? "";
        this.line.clear();
        return result;
    }

    private scan(this: mut<Decoder>, limit: uint32): string | null {
        const readingField = this.state === fields || this.state === trailing;
        let mark: uint8 = readingField && this.name === null ? 58 : 0;
        let first = this.offset;
        while (this.offset < this.input.len()) {
            if (!this.cr) {
                const left = this.input.len() - this.offset;
                const end =
                    limit !== 0 && left > limit - this.used ? this.offset + limit - this.used + 1 : this.input.len();
                const count = asciiRun(this.input.slice(this.offset, end), mark);
                this.offset += count;
                this.used += count;
                checkSize(this.used, limit);
                if (this.offset === this.input.len()) {
                    break;
                }
            }
            const at = this.offset;
            const byte = this.input[at];
            this.offset += 1;
            this.used += 1;
            checkSize(this.used, limit);
            if (this.cr) {
                if (byte !== 10) {
                    throw new Error("HPE_LF_EXPECTED: Expected LF after CR");
                }
                this.cr = false;
                return this.text(first, at === first ? at : at - 1);
            }
            if (byte === 13) {
                this.cr = true;
            } else if (byte === 10) {
                throw new Error("HPE_CR_EXPECTED: Bare LF");
            } else if ((byte < 32 && byte !== 9) || byte === 127) {
                throw new Error("HPE_INVALID_HEADER_TOKEN: Control byte");
            } else if (byte === 58) {
                const name = this.text(first, at);
                this.name = name;
                mark = 0;
                first = this.offset;
            } else if (byte >= 128) {
                this.keepRun(first, at);
                addUtf8(this.line, uint32(byte));
                first = this.offset;
            }
        }
        if (this.offset > first) {
            this.keepRun(first, this.cr ? this.offset - 1 : this.offset);
        }
        return null;
    }

    private addField(this: mut<Decoder>, line: string): void {
        checkSize(this.entries.len() + 1, this.maxFields);
        this.entries.push(field(replace(this.name, null), line, this.state === trailing));
    }

    private choose(this: mut<Decoder>, head: Head, format: Format): void {
        if (format.transfer && head.version === "HTTP/1.0") {
            throw new Error("HPE_INVALID_TRANSFER_ENCODING: No transfer coding on HTTP/1.0");
        }
        this.keep = !format.close && (head.version === "HTTP/1.1" || format.keep);
        this.used = 0;
        const status = head.status;
        if (this.response && status >= 100 && status < 200 && status !== 101) {
            this.state = startLine;
            return;
        }
        this.upgrade = status === 101 || (this.method === "CONNECT" && status >= 200 && status < 300);
        const length = format.length;
        if (this.upgrade || (this.response && (this.method === "HEAD" || status === 204 || status === 304))) {
            this.state = complete;
        } else if (format.chunked) {
            this.state = sizeLine;
        } else if (length !== null) {
            this.state = length === 0 ? complete : fixed;
            this.remaining = length;
        } else if (this.response) {
            this.keep = false;
            this.state = unbounded;
        } else if (format.transfer) {
            throw new Error("HPE_INVALID_TRANSFER_ENCODING: Final request coding must be chunked");
        } else {
            this.state = complete;
        }
    }

    informational(): boolean {
        return this.state === startLine;
    }

    head(this: mut<Decoder>): Head | null {
        this.check();
        try {
            while (this.state === startLine || this.state === fields) {
                const line = this.scan(headLimit);
                if (line === null) {
                    return null;
                }
                if (this.state === startLine) {
                    this.start = line;
                    this.state = fields;
                } else if (line.isEmpty() && this.name === null) {
                    const result = new Head(this.start, this.response, replace(this.entries, []));
                    this.choose(result, result.format);
                    return move(result);
                } else {
                    this.addField(line);
                }
            }
            throw new Error("ERR_INVALID_STATE: HTTP head already complete");
        } catch (error) {
            this.state = failed;
            throw move(error);
        }
    }

    private take(this: mut<Decoder>, count: uint32): uint8[] {
        if (this.offset === 0 && count === this.input.len()) {
            return replace(this.input, []);
        }
        const end = this.offset + count;
        const result = [...this.input.slice(this.offset, end)];
        this.offset = end;
        return move(result);
    }

    private data(this: mut<Decoder>): uint8[] {
        let count = this.input.len() - this.offset;
        if (this.state !== unbounded) {
            if (this.remaining < uint64(count)) {
                count = uint32(this.remaining);
            }
            this.remaining -= uint64(count);
            if (this.remaining === 0) {
                this.state = this.state === fixed ? complete : terminator;
            }
        }
        return this.take(count);
    }

    private advance(this: mut<Decoder>, line: string): void {
        if (this.state === sizeLine) {
            this.remaining = chunkSize(line);
            this.state = this.remaining === 0 ? trailing : payload;
            this.used = 0;
        } else if (this.state === terminator) {
            if (!line.isEmpty()) {
                throw new Error("HPE_INVALID_CHUNK_SIZE: Missing CRLF");
            }
            this.state = sizeLine;
            this.used = 0;
        } else if (this.state === trailing) {
            if (line.isEmpty() && this.name === null) {
                this.state = complete;
            } else {
                this.addField(line);
            }
        } else {
            throw new Error("ERR_INVALID_STATE: Missing HTTP head");
        }
    }

    read(this: mut<Decoder>): uint8[] | null {
        this.check();
        try {
            while (!this.done() && this.offset < this.input.len()) {
                if (this.state === fixed || this.state === payload || this.state === unbounded) {
                    return this.data();
                }
                const limit = this.state === trailing ? headLimit : chunkLineLimit;
                const line = this.scan(limit);
                if (line === null) {
                    return null;
                }
                this.advance(line);
            }
            return null;
        } catch (error) {
            this.state = failed;
            throw move(error);
        }
    }

    trailers(): Header[] {
        if (!this.done()) {
            throw new Error("ERR_INVALID_STATE: Body not finished");
        }
        return [...this.entries];
    }

    rest(this: mut<Decoder>): uint8[] {
        if (!this.done()) {
            throw new Error("ERR_INVALID_STATE: Body not finished");
        }
        return this.take(this.input.len() - this.offset);
    }
}
