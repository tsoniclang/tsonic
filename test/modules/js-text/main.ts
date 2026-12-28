import { TextDecoder, TextEncoder, TextDecodeOptions, TextDecoderOptions, TextEncodeIntoResult } from "js:text";

export function main(): void {
    const original = "text";
    if (copy(original) !== "text") throw new Error("clone");
    const bytes = "café".toBytes();
    let decoder = new TextDecoder();
    if (decoder.decode(bytes.slice(0)) !== "café") throw new Error("text");

    let options = new TextDecoderOptions();
    options.fatal = true;
    options.ignoreBOM = true;
    let reader = new TextDecoder("utf-8", options);
    const writer = new TextEncoder();
    if (reader.encoding !== writer.encoding || !reader.fatal || !reader.ignoreBOM) throw new Error("options");
    let buffer: uint8[] = [0, 0, 0];
    const count = writer.encodeInto("abc", buffer.slice(0));
    const expected = new TextEncodeIntoResult(3, 3);
    if (count.read !== expected.read || count.written !== expected.written) throw new Error("count");
    let mode = new TextDecodeOptions();
    mode.stream = false;
    if (reader.decode(buffer.slice(0), mode) !== "abc") throw new Error("decode");
}
