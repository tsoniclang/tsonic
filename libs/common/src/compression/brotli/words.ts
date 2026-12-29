import { corrupt } from "../input";
import { transform } from "./transforms";
import { power } from "./bits";

function change(bytes: mut<uint8[]>, at: uint32): uint32 {
    const first = bytes[at];
    if (first < 192) {
        if (first >= 97 && first <= 122) {
            bytes[at] ^= 32;
        }
        return 1;
    }
    if (first < 224) {
        if (at + 1 < bytes.len()) {
            bytes[at + 1] ^= 32;
        }
        return 2;
    }
    if (at + 2 < bytes.len()) {
        bytes[at + 2] ^= 5;
    }
    return 3;
}

export function word(dictionary: Slice<uint8>, length: uint32, id: uint32): uint8[] {
    if (length < 4 || length > 24) {
        return corrupt("Invalid Brotli word length");
    }
    const widths: uint32[25] = [0, 0, 0, 0, 10, 10, 11, 11, 10, 10, 10, 10, 10, 9, 9, 8, 7, 7, 8, 7, 7, 6, 6, 5, 5];
    const width = widths[length];
    const code = id >> width;
    if (code > 120) {
        return corrupt("Invalid Brotli transform");
    }
    let base = length * (id & (power(width) - 1));
    for (let i: uint32 = 4; i < length; i += 1) {
        base += i * power(widths[i]);
    }
    const operation = transform(code);
    const action = operation.action;
    const dropFirst: uint32 = action >= 3 && action <= 11 ? action - 2 : 0;
    const dropLast: uint32 = action >= 12 ? action - 11 : 0;
    let bytes: uint8[] = [];
    for (const byte of operation.before) {
        bytes.push(byte);
    }
    for (let i = dropFirst; i + dropLast < length; i += 1) {
        bytes.push(dictionary[base + i]);
    }
    if (action === 1 || action === 2) {
        let at = operation.before.len();
        while (at < bytes.len()) {
            at += change(bytes, at);
            if (action === 1) {
                break;
            }
        }
    }
    for (const byte of operation.after) {
        bytes.push(byte);
    }
    return move(bytes);
}
