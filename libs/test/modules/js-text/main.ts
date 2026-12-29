import { toBytes } from "common:text";
import { TextDecodeOptions, TextDecoder, TextDecoderOptions, TextEncodeIntoResult, TextEncoder } from "js:text";

export function main(): void {
    const original = "text";
    if (original.clone() !== "text") {
        throw new Error("clone");
    }
    const bytes = "café".toBytes();
    let decoder = new TextDecoder();
    if (decoder.decode(bytes.slice(0)) !== "café") {
        throw new Error("text");
    }

    let options = new TextDecoderOptions();
    options.fatal = true;
    options.ignoreBOM = true;
    let reader = new TextDecoder("utf-8", options);
    const writer = new TextEncoder();
    if (reader.encoding !== writer.encoding || !reader.fatal || !reader.ignoreBOM) {
        throw new Error("options");
    }
    let buffer: uint8[] = [0, 0, 0];
    const count = writer.encodeInto("abc", buffer.slice(0));
    const expected = new TextEncodeIntoResult(3, 3);
    if (count.read !== expected.read || count.written !== expected.written) {
        throw new Error("count");
    }
    let mode = new TextDecodeOptions();
    mode.stream = false;
    if (reader.decode(buffer.slice(0), mode) !== "abc") {
        throw new Error("decode");
    }
}

// The checker validates these calls without executing host operations.

function observe<T>(value: T): void {}

function checkTextDecodeOptionsFields(subject: TextDecodeOptions): void {
    observe(subject.stream);
}
function checkTextDecodeOptionsConstruction(): void {
    new TextDecodeOptions();
}

function checkTextDecoderFields(subject: TextDecoder): void {
    observe(subject.encoding);
    observe(subject.fatal);
    observe(subject.ignoreBOM);
}

function checkTextDecoderConstruction(): void {
    new TextDecoder();
}
function checkTextDecoderDecode(subject: mut<TextDecoder>): void {
    subject.decode();
}

function checkTextDecoderOptionsFields(subject: TextDecoderOptions): void {
    observe(subject.fatal);
    observe(subject.ignoreBOM);
}

function checkTextDecoderOptionsConstruction(): void {
    new TextDecoderOptions();
}

function checkTextEncodeIntoResultFields(subject: TextEncodeIntoResult): void {
    observe(subject.read);
    observe(subject.written);
}

function checkTextEncodeIntoResultConstruction(read: uint32, written: uint32): void {
    new TextEncodeIntoResult(read, written);
}

function checkTextEncoderFields(subject: TextEncoder): void {
    observe(subject.encoding);
}
function checkTextEncoderConstruction(): void {
    new TextEncoder();
}

function checkTextEncoderEncodeInto(subject: TextEncoder, text: string, destination: mut<Slice<uint8>>): void {
    subject.encodeInto(text, destination);
}
