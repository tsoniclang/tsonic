import { fromBytes } from "common:text";
import { addUtf8 } from "./text/utf8";
import { encodeBytes, decodeText } from "./text/base64";

function invalidCharacter(): Error {
    return new Error("ERR_INVALID_CHARACTER: Invalid character");
}

export function btoa(data: string): string {
    let bytes: uint8[] = [];
    for (const c of data) {
        if (c.code > 255) {
            throw invalidCharacter();
        }
        bytes.push(uint8(c.code));
    }
    return encodeBytes(bytes, false);
}

export function atob(data: string): string {
    const bytes = decodeText(data, false);
    if (bytes === null) {
        throw invalidCharacter();
    }
    let out: uint8[] = [];
    for (const byte of bytes) {
        addUtf8(out, uint32(byte));
    }
    const text = fromBytes(out);
    if (text === null) {
        throw invalidCharacter();
    }
    return text;
}
