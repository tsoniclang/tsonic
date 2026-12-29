import { fromBytes } from "common:text";
import { crypto } from "js:crypto";
import { console } from "js:console";

function hexDigit(value: uint8): uint8 {
    if (value < 10) return 0x30 + value;
    return 0x61 + (value - 10);
}

function hexadecimal(bytes: Slice<uint8>): string {
    let result: uint8[] = [];
    for (const byte of bytes) {
        result.push(hexDigit(byte >> 4));
        result.push(hexDigit(byte & 0x0F));
    }
    const text = fromBytes(result);
    if (text === null) throw new Error("hex conversion failed");
    return text;
}

export async function main(): Task<void> {
    const subtle = crypto.subtle();
    let empty: uint8[] = [];
    const digest = await subtle.digest("SHA-256", move(empty));
    console.log("sha256 empty: " + hexadecimal(digest));
}
