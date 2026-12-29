import { characterCount, contains, fromCode, isEmpty, parseUint32, split, startsWith } from "common:text";
import { Copy } from "lang:capabilities";

export class IPv6Address implements Copy {
    readonly w0: uint32;
    readonly w1: uint32;
    readonly w2: uint32;
    readonly w3: uint32;

    constructor(w0: uint32, w1: uint32, w2: uint32, w3: uint32) {
        this.w0 = w0;
        this.w1 = w1;
        this.w2 = w2;
        this.w3 = w3;
    }
}

export function isIPv4(input: string): boolean {
    return parseIPv4(input) !== null;
}

export function isIPv6(input: string): boolean {
    return parseIPv6(input) !== null;
}

export function isIP(input: string): int32 {
    if (parseIPv4(input) !== null) {
        return 4;
    }
    if (parseIPv6(input) !== null) {
        return 6;
    }
    return 0;
}

export function parseIPv4(text: string): uint32 | null {
    const parts = text.split(".");
    if (parts.len() !== 4) {
        return null;
    }
    let value: uint32 = 0;
    for (const part of parts) {
        if (part.isEmpty()) {
            return null;
        }
        if (part.characterCount() > 3) {
            return null;
        }
        if (part.characterCount() > 1 && part.startsWith("0")) {
            return null;
        }
        for (const character of part) {
            const code = character.code;
            if (code < 48 || code > 57) {
                return null;
            }
        }
        const octet = parseUint32(part);
        if (octet === null || octet > 255) {
            return null;
        }
        value = (value << 8) | octet;
    }
    return value;
}

function parseHexGroup(part: string): uint32 | null {
    if (part.isEmpty() || part.characterCount() > 4) {
        return null;
    }
    let value: uint32 = 0;
    for (const character of part) {
        const code = character.code;
        let digit: uint32 = 0;
        if (code >= 48 && code <= 57) {
            digit = code - 48;
        } else if (code >= 65 && code <= 70) {
            digit = code - 55;
        } else if (code >= 97 && code <= 102) {
            digit = code - 87;
        } else {
            return null;
        }
        value = (value << 4) | digit;
    }
    return value;
}

function parseIPv6Groups(text: string, allowIPv4: boolean): uint32[] | null {
    let groups: uint32[] = [];
    if (text.isEmpty()) {
        return move(groups);
    }
    const parts = text.split(":");
    let index: uint32 = 0;
    while (index < parts.len()) {
        const part = parts[index];
        if (part.isEmpty()) {
            return null;
        }
        if (part.contains(".")) {
            if (!allowIPv4 || index !== parts.len() - 1) {
                return null;
            }
            const v4 = parseIPv4(part);
            if (v4 === null) {
                return null;
            }
            groups.push(v4 >> 16);
            groups.push(v4 & 65535);
        } else {
            const group = parseHexGroup(part);
            if (group === null) {
                return null;
            }
            groups.push(group);
        }
        index += 1;
    }
    return move(groups);
}

function packIPv6(groups: uint32[]): IPv6Address {
    const w0 = (groups[0] << 16) | groups[1];
    const w1 = (groups[2] << 16) | groups[3];
    const w2 = (groups[4] << 16) | groups[5];
    const w3 = (groups[6] << 16) | groups[7];
    return new IPv6Address(w0, w1, w2, w3);
}

export function parseIPv6(text: string): IPv6Address | null {
    let body = text;
    const zoneParts = body.split("%");
    if (zoneParts.len() === 2) {
        const zone = zoneParts[1];
        if (zone.isEmpty()) {
            return null;
        }
        for (const character of zone) {
            const code = character.code;
            if (code === 45 || code === 46 || code === 58) {
                continue;
            }
            if (code >= 48 && code <= 57) {
                continue;
            }
            if (code >= 65 && code <= 90) {
                continue;
            }
            if (code >= 97 && code <= 122) {
                continue;
            }
            return null;
        }
        body = zoneParts[0];
    } else if (zoneParts.len() > 2) {
        return null;
    }
    if (body.isEmpty()) {
        return null;
    }
    const halves = body.split("::");
    if (halves.len() > 2) {
        return null;
    }
    if (halves.len() === 1) {
        const only = parseIPv6Groups(halves[0], true);
        if (only === null || only.len() !== 8) {
            return null;
        }
        return packIPv6(only);
    }
    const left = parseIPv6Groups(halves[0], false);
    if (left === null) {
        return null;
    }
    const right = parseIPv6Groups(halves[1], true);
    if (right === null) {
        return null;
    }
    const explicit = left.len() + right.len();
    if (explicit > 7) {
        return null;
    }
    let all: uint32[] = [];
    for (const group of left) {
        all.push(group);
    }
    let zeros: uint32 = 8 - explicit;
    while (zeros > 0) {
        all.push(0);
        zeros -= 1;
    }
    for (const group of right) {
        all.push(group);
    }
    return packIPv6(all);
}

function hexGroup(group: uint32): string {
    if (group === 0) {
        return "0";
    }
    let value = group;
    let text = "";
    while (value !== 0) {
        const digit = value & 15;
        const character = fromCode(digit < 10 ? 48 + digit : 87 + digit);
        if (character === null) {
            throw new Error("An IPv6 digit must be ASCII");
        }
        text = character + text;
        value = value >> 4;
    }
    return text;
}

export function formatIPv6(address: IPv6Address): string {
    const a = address.w0;
    const b = address.w1;
    const c = address.w2;
    const d = address.w3;
    // Node prints a dotted tail for IPv4-mapped addresses and for exactly six leading zero groups.
    if (a === 0 && b === 0 && (c === 65535 || (c === 0 && d > 65535))) {
        const prefix = c === 65535 ? "::ffff:" : "::";
        return prefix + `${d >> 24}.${(d >> 16) & 255}.${(d >> 8) & 255}.${d & 255}`;
    }
    const words: uint32[] = [a >> 16, a & 65535, b >> 16, b & 65535, c >> 16, c & 65535, d >> 16, d & 65535];
    // Compress the first longest run of at least two zeros.
    let start: uint32 = 8;
    let longest: uint32 = 1;
    let run: uint32 = 0;
    for (let i: uint32 = 0; i < 8; i += 1) {
        run = words[i] === 0 ? run + 1 : 0;
        if (run > longest) {
            longest = run;
            start = i + 1 - run;
        }
    }
    let text = "";
    for (let i: uint32 = 0; i < 8; i += 1) {
        if (i === start) {
            text += "::";
            i += longest - 1;
        } else {
            if (i !== 0 && i !== start + longest) {
                text += ":";
            }
            text += hexGroup(words[i]);
        }
    }
    return text;
}
