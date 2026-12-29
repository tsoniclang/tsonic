import { Buffer, isAscii, isUtf8, maxLength, stringMaxLength, transcode } from "node:buffer";

export function main(): void {
    const data = Buffer.from("café");
    if (Buffer.byteLength("café") !== 5 || data.len() !== 5) {
        throw new Error("length");
    }
    if (!isUtf8(data.slice(0)) || isAscii(data.slice(0))) {
        throw new Error("encoding");
    }
}

// The checker validates these calls without executing host operations.

function checkBufferAlloc(size: uint32): void {
    Buffer.alloc(size);
}
function checkBufferByteLength(text: string): void {
    Buffer.byteLength(text);
}
function checkBufferCompare(a: Slice<uint8>, b: Slice<uint8>): void {
    Buffer.compare(a, b);
}
function checkBufferConcat(chunks: Slice<uint8[]>): void {
    Buffer.concat(chunks);
}
function checkBufferEquals(a: Slice<uint8>, b: Slice<uint8>): void {
    Buffer.equals(a, b);
}
function checkBufferFrom(text: string): void {
    Buffer.from(text);
}
function checkIsAscii(data: Slice<uint8>): void {
    isAscii(data);
}
function checkIsUtf8(data: Slice<uint8>): void {
    isUtf8(data);
}
function checkMaxLength(): void {
    maxLength();
}
function checkStringMaxLength(): void {
    stringMaxLength();
}
function checkTranscode(source: Slice<uint8>, from: string, to: string): void {
    transcode(source, from, to);
}
