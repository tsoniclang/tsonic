import { TextEncoder, TextDecoder, TextDecoderOptions, TextDecodeOptions, console } from "js:globals";
export function main(): void {
    const encoder = new TextEncoder();
    let decoder = new TextDecoder("utf-8");
    let options = new TextDecodeOptions();
    options.stream = true;
    const head: uint8[] = [0xE2, 0x82];
    const tail: uint8[] = [0xAC];
    if (decoder.decode(head, new TextDecodeOptions()) !== "�") throw new Error("incomplete final sequence");
    if (decoder.decode(head, options) !== "") throw new Error("partial result");
    if (decoder.decode(tail) !== "€") throw new Error("split UTF-8");
    if (decoder.decode() !== "") throw new Error("flush");
    const data = encoder.encode("A€");
    if (decoder.decode(data) !== "A€") throw new Error("round trip");
    let strict = new TextDecoderOptions();
    strict.fatal = true;
    let fatal = new TextDecoder("utf8", strict);
    try { fatal.decode(head); }
    catch (error) { if (error.message.startsWith("ERR_ENCODING_INVALID:")) console.log("fatal"); }
}
