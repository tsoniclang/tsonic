import { Buffer, constants, isAscii, isUtf8, transcode } from "node:buffer";

export function byteLengthText(text, encoding) { return Buffer.byteLength(text, encoding); }
export function encodeText(text, encoding) { return Buffer.from(text, encoding); }
export function transcodeBytes(source, from, to) {
    try {
        return transcode(source, from, to);
    } catch (error) {
        throw new Error(error.code + ": " + error.message);
    }
}
export function isAsciiBytes(data) { return isAscii(data); }
export function isUtf8Bytes(data) { return isUtf8(data); }
export function maxLengthNative() { return BigInt(constants.MAX_LENGTH); }
export function stringMaxLengthNative() { return constants.MAX_STRING_LENGTH; }
