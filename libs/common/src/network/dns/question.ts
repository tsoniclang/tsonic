import { fromCode, split, toBytes, toLowercase } from "../../text";
import { fillRandom } from "../../random";
import { parseIPv4, parseIPv6 } from "../ip";
import { hexDigit } from "../../text/hex";

function nibbles(word: uint32): string {
    let result = "";
    let value = word;
    for (let i: uint32 = 0; i < 8; i += 1) {
        const digit = fromCode(uint32(hexDigit(value & 15)));
        if (digit === null) {
            throw new Error("EINVAL: Invalid hexadecimal digit");
        }
        result += digit.toLowercase() + ".";
        value = value >> 4;
    }
    return result;
}

function reverse(text: string): string {
    const v4 = parseIPv4(text);
    if (v4 !== null) {
        return `${v4 & 255}.${(v4 >> 8) & 255}.${(v4 >> 16) & 255}.${v4 >> 24}.in-addr.arpa`;
    }
    const v6 = parseIPv6(text);
    if (v6 === null) {
        throw new Error("EINVAL: Invalid IP address");
    }
    return nibbles(v6.w3) + nibbles(v6.w2) + nibbles(v6.w1) + nibbles(v6.w0) + "ip6.arpa";
}

export function addWord(bytes: mut<uint8[]>, value: uint32): void {
    bytes.push(uint8(value >> 8));
    bytes.push(uint8(value & 255));
}

// Escape delimiters and non-printable octets before comparing whole names.
// Only ASCII letters can then change during case folding.
export function labelText(label: Slice<uint8>): string {
    let value = "";
    for (const byte of label) {
        const n = uint32(byte);
        if (n < 33 || n > 126) {
            value += `\\${n / 100}${(n / 10) % 10}${n % 10}`;
        } else {
            if (n === 46 || n === 92) {
                value += "\\";
            }
            const ch = fromCode(n);
            if (ch === null) {
                throw new Error("EBADRESP: Invalid label");
            }
            value += ch;
        }
    }
    return value;
}

function appendName(bytes: mut<uint8[]>, name: string): string {
    if (name === ".") {
        bytes.push(0);
        return "";
    }
    const parts = name.split(".");
    const first = bytes.len();
    let result = "";
    for (let i: uint32 = 0; i < parts.len(); i += 1) {
        const label = parts[i].toBytes();
        if (label.len() === 0 && i + 1 === parts.len() && i !== 0) {
            break;
        }
        if (label.len() === 0 || label.len() > 63 || bytes.len() - first + label.len() + 2 > 255) {
            throw new Error("EBADNAME: Invalid DNS name");
        }
        bytes.push(uint8(label.len()));
        for (const byte of label) {
            bytes.push(byte);
        }
        if (i !== 0) {
            result += ".";
        }
        result += labelText(label);
    }
    bytes.push(0);
    return result;
}

export class Question {
    readonly id: uint32;
    readonly name: string;
    readonly kind: uint32;
    readonly bytes: uint8[];

    constructor(host: string, kind: uint32) {
        let bytes: uint8[] = [0, 0];
        fillRandom(bytes);
        this.id = (uint32(bytes[0]) << 8) | uint32(bytes[1]);
        addWord(bytes, 0x0100);
        addWord(bytes, 1);
        addWord(bytes, 0);
        addWord(bytes, 0);
        addWord(bytes, 0);
        this.name = appendName(bytes, kind === 0 ? reverse(host) : host);
        this.kind = kind === 0 ? 12 : kind;
        addWord(bytes, this.kind);
        addWord(bytes, 1);
        this.bytes = move(bytes);
    }
}
