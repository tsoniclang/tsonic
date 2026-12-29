import { StringDecoder } from "node:string_decoder";

export function main(): void {
    let decoder = new StringDecoder("utf8");
    const a: uint8[] = [195];
    const b: uint8[] = [169];
    if (decoder.write(a.slice(0)) !== "") {
        throw new Error("partial");
    }
    if (decoder.end(b.slice(0)) !== "é") {
        throw new Error("complete");
    }
}

// The checker validates these calls without executing host operations.

function checkStringDecoderConstruction(): void {
    new StringDecoder();
}
function checkStringDecoderWrite(subject: mut<StringDecoder>, data: Slice<uint8>): void {
    subject.write(data);
}
function checkStringDecoderEnd(subject: mut<StringDecoder>): void {
    subject.end();
}
