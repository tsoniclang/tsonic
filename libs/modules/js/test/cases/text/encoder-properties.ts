import { TextEncoder, TextEncodeIntoResult, TextDecoderOptions } from "js:text";
import { console } from "js:console";

export function main(): void {
    const encoder = new TextEncoder();
    if (encoder.encoding !== "utf-8") throw new Error("TextEncoder.encoding");
    const made = new TextEncodeIntoResult(7, 9);
    if (made.read !== 7 || made.written !== 9) throw new Error("TextEncodeIntoResult fields");
    let options = new TextDecoderOptions();
    options.ignoreBOM = true;
    if (!(options.ignoreBOM ?? false)) throw new Error("ignoreBOM");
    let bytes: uint8[] = [170, 0, 0, 0, 0, 221];
    const result = encoder.encodeInto("A€", bytes.slice(1, 5));
    if (result.written !== 4) throw new Error("encodeInto counts");
    if (bytes[0] !== 170 || bytes[1] !== 65 || bytes[2] !== 226 || bytes[3] !== 130 || bytes[4] !== 172 || bytes[5] !== 221) throw new Error("encodeInto bytes");
    const ascii = encoder.encodeInto("hello", bytes);
    if (ascii.read !== 5 || ascii.written !== 5) throw new Error("ASCII count");
    console.log("offset ok");
}
