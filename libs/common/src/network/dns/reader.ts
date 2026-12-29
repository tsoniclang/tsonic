import { fromBytes, isEmpty } from "../../text";
import { Utf8State, decodeUtf8, finishUtf8 } from "../../text/utf8";
import { labelText } from "./question";

export function malformed(): Error {
    return new Error("EBADRESP: Malformed DNS response");
}

export class Reader {
    private readonly bytes: borrow<Slice<uint8>, bytes>;
    private at: uint32;
    private end: uint32;

    constructor(bytes: Slice<uint8>) {
        this.at = 0;
        this.end = bytes.len();
        this.bytes = bytes;
    }

    remaining(): uint32 {
        return this.end - this.at;
    }

    bound(this: mut<Reader>, count: uint32): void {
        if (count > this.remaining()) {
            throw malformed();
        }
        this.end = this.at + count;
    }

    finish(this: mut<Reader>): void {
        if (this.remaining() !== 0) {
            throw malformed();
        }
        this.end = this.bytes.len();
    }

    skip(this: mut<Reader>, count: uint32): void {
        if (count > this.remaining()) {
            throw malformed();
        }
        this.at += count;
    }

    byte(this: mut<Reader>): uint32 {
        if (this.at >= this.end) {
            throw malformed();
        }
        const value = this.bytes[this.at];
        this.at += 1;
        return uint32(value);
    }

    word(this: mut<Reader>): uint32 {
        const high = this.byte();
        return (high << 8) | this.byte();
    }

    number(this: mut<Reader>): uint32 {
        const high = this.word();
        return (high << 16) | this.word();
    }

    text(this: mut<Reader>, count: uint32): string {
        const first = this.at;
        this.skip(count);
        let state = new Utf8State();
        let out: uint8[] = [];
        decodeUtf8(state, this.bytes.slice(first, this.at), false, out);
        finishUtf8(state, false, out);
        const value = fromBytes(out);
        if (value === null) {
            throw malformed();
        }
        return value;
    }

    chunk(this: mut<Reader>): string {
        const count = this.byte();
        return this.text(count);
    }

    rest(this: mut<Reader>): uint8[] {
        let result: uint8[] = [];
        while (this.at < this.end) {
            result.push(this.bytes[this.at]);
            this.at += 1;
        }
        return move(result);
    }

    name(this: mut<Reader>): string {
        let cursor = this.at;
        let bound = this.end;
        let jumped = false;
        let size: uint32 = 1;
        let text = "";
        while (cursor < bound) {
            const begin = cursor;
            const length = uint32(this.bytes[cursor]);
            cursor += 1;
            if (length === 0) {
                if (!jumped) {
                    this.at = cursor;
                }
                return text;
            }
            if ((length & 192) === 192) {
                if (cursor >= bound) {
                    throw malformed();
                }
                const target = ((length & 63) << 8) | uint32(this.bytes[cursor]);
                if (target < 12 || target >= begin) {
                    throw malformed();
                }
                if (!jumped) {
                    this.at = cursor + 1;
                }
                jumped = true;
                bound = begin;
                cursor = target;
                continue;
            }
            if (length > 63 || length > bound - cursor) {
                throw malformed();
            }
            size += length + 1;
            if (size > 255) {
                throw malformed();
            }
            if (!text.isEmpty()) {
                text += ".";
            }
            text += labelText(this.bytes.slice(cursor, cursor + length));
            cursor += length;
        }
        throw malformed();
    }
}
