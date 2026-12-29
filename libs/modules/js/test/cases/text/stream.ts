import { startsWith, toBytes } from "common:text";
import { TextDecoder, TextDecoderOptions, TextDecodeOptions } from "js:text";
import { console } from "js:console";
export function main(): void {
    let decoder = new TextDecoder("utf-8");
    let options = new TextDecodeOptions();
    options.stream = true;
    const head: uint8[] = [0xE2, 0x82];
    const tail: uint8[] = [0xAC];
    if (decoder.decode(head, new TextDecodeOptions()) !== "�") throw new Error("incomplete final sequence");
    if (decoder.decode(head, options) !== "") throw new Error("partial result");
    if (decoder.decode(tail) !== "€") throw new Error("split UTF-8");
    if (decoder.decode() !== "") throw new Error("flush");
    const data = "A€".toBytes();
    if (decoder.decode(data) !== "A€") throw new Error("round trip");
    let strict = new TextDecoderOptions();
    strict.fatal = true;
    let fatal = new TextDecoder("utf8", strict);
    try { fatal.decode(head); }
    catch (error) { if (error.message.startsWith("ERR_ENCODING_INVALID:")) console.log("fatal"); }
}
