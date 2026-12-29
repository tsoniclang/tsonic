import { byteCount } from "../text";
// Owns the reading of the input, the scheme, and the authority: user, password, host and port.
import { parseHost } from "./address";
import { addEncoded, textOfBytes, userinfoSet } from "./percent";
import { parsePathStart } from "./path";
import { defaultPort, isSpecial, UrlRecord } from "./record";

// The characters without tabs and line ends and, with `trim`, without the leading and trailing controls and spaces.
export function cleaned(text: string, trim: boolean): uint32[] {
    let out: uint32[] = [];
    out.reserve(text.byteCount());
    let keep: uint32 = 0;
    for (const c of text) {
        if (c.code === 9 || c.code === 10 || c.code === 13) {
            continue;
        }
        if (trim && out.len() === 0 && c.code <= 0x20) {
            continue;
        }
        out.push(c.code);
        if (c.code > 0x20) {
            keep = out.len();
        }
    }
    while (trim && out.len() > keep) {
        const removed = out.pop();
    }
    return move(out);
}

function isSchemeCharacter(c: uint32): boolean {
    return (
        (c >= char("a").code && c <= char("z").code) ||
        (c >= char("A").code && c <= char("Z").code) ||
        (c >= char("0").code && c <= char("9").code) ||
        c === char("+").code ||
        c === char("-").code ||
        c === char(".").code
    );
}

// The number of characters of the scheme in front of ':', or 0.
export function schemeLength(input: Slice<uint32>): uint32 {
    if (input.len() === 0) {
        return 0;
    }
    const first = input[0] | 32;
    if (first < char("a").code || first > char("z").code) {
        return 0;
    }
    let i: uint32 = 1;
    while (i < input.len() && isSchemeCharacter(input[i])) {
        i += 1;
    }
    return i < input.len() && input[i] === char(":").code ? i : 0;
}

export function schemeText(input: Slice<uint32>, length: uint32): string {
    let out: uint8[] = [];
    out.reserve(length);
    for (const c of input.slice(0, length)) {
        out.push(uint8(c >= char("A").code && c <= char("Z").code ? c + 32 : c));
    }
    return textOfBytes(out);
}

export function skipSlashes(input: Slice<uint32>, start: uint32): uint32 {
    let i = start;
    while (i < input.len() && (input[i] === char("/").code || input[i] === char("\\").code)) {
        i += 1;
    }
    return i;
}

// The end of a host and port: the first ':' outside of brackets, or the count.
export function portColon(input: Slice<uint32>): uint32 {
    let brackets = false;
    for (let i: uint32 = 0; i < input.len(); i += 1) {
        if (input[i] === char("[").code) {
            brackets = true;
        } else if (input[i] === char("]").code) {
            brackets = false;
        } else if (input[i] === char(":").code && !brackets) {
            return i;
        }
    }
    return input.len();
}

// The port that the digits give, or -1 if they are too large.
export function portNumber(digits: Slice<uint32>): int32 {
    let value: int32 = 0;
    for (const c of digits) {
        value = value * 10 + int32(c - char("0").code);
        if (value > 65535) {
            return -1;
        }
    }
    return value;
}

function setPort(url: mut<UrlRecord>, digits: Slice<uint32>): boolean {
    if (digits.len() === 0) {
        return true;
    }
    for (const c of digits) {
        if (c < char("0").code || c > char("9").code) {
            return false;
        }
    }
    const port = portNumber(digits);
    if (port < 0) {
        return false;
    }
    const standard = defaultPort(url.scheme);
    url.port = standard !== null && standard === port ? null : port;
    return true;
}

function setUserinfo(url: mut<UrlRecord>, input: Slice<uint32>): void {
    let name: uint8[] = [];
    let password: uint8[] = [];
    let second = false;
    for (const c of input) {
        if (c === char(":").code && !second) {
            second = true;
        } else if (second) {
            addEncoded(password, c, userinfoSet);
        } else {
            addEncoded(name, c, userinfoSet);
        }
    }
    url.username = textOfBytes(name);
    url.password = textOfBytes(password);
}

// The authority from `start`, and what follows it.
export function parseAuthority(url: mut<UrlRecord>, input: Slice<uint32>, start: uint32): boolean {
    const special = isSpecial(url.scheme);
    let hostStart = start;
    let end = start;
    let colonSeen = false;
    while (end < input.len()) {
        const c = input[end];
        if (
            c === char("/").code ||
            c === char("?").code ||
            c === char("#").code ||
            (special && c === char("\\").code)
        ) {
            break;
        }
        if (c === char("@").code) {
            hostStart = end + 1;
            colonSeen = false;
        } else if (c === char(":").code) {
            colonSeen = true;
        }
        end += 1;
    }
    if (hostStart > start) {
        if (hostStart === end) {
            return false;
        }
        setUserinfo(url, input.slice(start, hostStart - 1));
    }
    const authority = input.slice(hostStart, end);
    const colon = colonSeen ? portColon(authority) : authority.len();
    if (colon === 0 && (special || colon < authority.len())) {
        return false;
    }
    const host = parseHost(authority.slice(0, colon), !special);
    if (host === null && colon > 0) {
        return false;
    }
    url.host = host ?? "";
    if (colon < authority.len() && !setPort(url, authority.slice(colon + 1))) {
        return false;
    }
    parsePathStart(url, input, end);
    return true;
}
