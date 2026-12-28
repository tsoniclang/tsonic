import { startsWith } from "common:text";
import { TextEncoder, TextDecoder } from "js:text";
import { console } from "js:console";
export function main(): void {
    let bytes: uint8[] = [1, 2, 3, 4, 5, 6];
    const encoder = new TextEncoder();
    const result = encoder.encodeInto("€ab", bytes.slice(1, 5));
    if (bytes[0] !== 1 || bytes[5] !== 6 || result.written !== 4) throw new Error("outside view");
    let decoder = new TextDecoder();
    console.log(decoder.decode(bytes.slice(1, 5)));
    try { new TextDecoder("invalid"); }
    catch (error) { if (error.message.startsWith("ERR_INVALID_ARG_VALUE:")) console.log("label"); }
}
