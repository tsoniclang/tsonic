import { fromBytes } from "common:text";
import { addUtf8 } from "common:text/utf8";
import { decodeText, encodeBytes } from "common:text/base64";

export function atob(data: string): string {
    const bytes = decodeText(data, false);
    if (bytes === null) {
        throw new Error("ERR_INVALID_CHARACTER: The base64 text is not valid");
    }
    let result: uint8[] = [];
    for (const byte of bytes) {
        addUtf8(result, uint32(byte));
    }
    const text = fromBytes(result);
    if (text === null) {
        throw new Error("ERR_INVALID_CHARACTER: The base64 text is not valid");
    }
    return text;
}

export function btoa(data: string): string {
    let bytes: uint8[] = [];
    for (const character of data) {
        const code = character.code;
        if (code > 255) {
            throw new Error("ERR_INVALID_CHARACTER: The text contains a character above 0xFF");
        }
        bytes.push(uint8(code));
    }
    return encodeBytes(bytes, false);
}
