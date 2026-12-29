import { isEmpty, toBytes } from "common:text";
import { Buffer as NodeBuffer, isAscii as isAsciiBytes, isUtf8 as isUtf8Bytes, constants as limits } from "buffer";
import { uint32From, uint64From } from "common:numbers/exact";
import { maxLengthNative as jsMaxLengthNative, transcodeBytes } from "./buffer/host.js";
import { joinBytes } from "./text/join";
import { normalizeEncoding } from "./buffer/encoding";
function byteLengthText(text: string, encoding: string): uint32 {
    return uint32From(NodeBuffer.byteLength(text, encoding));
}

function maxLengthNative(): uint64 {
    return uint64From(jsMaxLengthNative());
}
function stringMaxLengthNative(): uint32 {
    return uint32From(limits().MAX_STRING_LENGTH());
}

export class Buffer {
    private constructor() {}

    static alloc(size: uint32): uint8[] {
        return Buffer.alloc(size, 0);
    }

    static alloc(size: uint32, fill: uint8): uint8[] {
        checkSize(uint64(size));
        let result: uint8[] = [];
        result.resize(size, fill);
        return move(result);
    }

    static byteLength(text: string): uint32 {
        return byteLengthText(text, "utf8");
    }

    static byteLength(text: string, encoding: string): uint32 {
        return byteLengthText(text, encoding);
    }

    static compare(a: Slice<uint8>, b: Slice<uint8>): int32 {
        for (let i: uint32 = 0; i < a.len() && i < b.len(); i += 1) {
            if (a[i] < b[i]) {
                return -1;
            }
            if (a[i] > b[i]) {
                return 1;
            }
        }
        if (a.len() === b.len()) {
            return 0;
        }
        return a.len() < b.len() ? -1 : 1;
    }

    static concat(chunks: Slice<uint8[]>): uint8[] {
        return joinBytes(chunks);
    }

    static equals(a: Slice<uint8>, b: Slice<uint8>): boolean {
        return a.len() === b.len() && Buffer.compare(a, b) === 0;
    }

    static from(data: Slice<uint8>): uint8[] {
        return [...data];
    }

    static from(text: string): uint8[] {
        return text.toBytes();
    }

    static from(text: string, encoding: string): uint8[] {
        return NodeBuffer.from(text, encoding.isEmpty() ? "utf8" : normalizeEncoding(encoding));
    }
}

function checkSize(size: uint64): void {
    if (size > 4294967295 || size > maxLength()) {
        throw new Error("ERR_OUT_OF_RANGE: The buffer is too large");
    }
}

export function isAscii(data: Slice<uint8>): boolean {
    return isAsciiBytes(data);
}
export function isUtf8(data: Slice<uint8>): boolean {
    return isUtf8Bytes(data);
}
export function maxLength(): uint64 {
    return maxLengthNative();
}
export function stringMaxLength(): uint32 {
    return stringMaxLengthNative();
}

export function transcode(source: Slice<uint8>, from: string, to: string): uint8[] {
    return transcodeBytes(source, from, to);
}
