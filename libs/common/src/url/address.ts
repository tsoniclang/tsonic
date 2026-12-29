import { contains, isEmpty, startsWith, toBytes, toLowercase } from "../text";
import { nativeDomainToAscii, nativeDomainToUnicode } from "./host";
// Owns the host parser of the URL Standard.
import { endsInNumber, parseIpv4 } from "./ipv4";
import { parseIpv6 } from "./ipv6";
import { addEncoded, controlSet, decodeText, textOfBytes } from "./percent";
import { addUtf8 } from "../text/utf8";

// The caller passes the ASCII hostname after parsing it.
export function unicodeHost(domain: string): string {
    if (!domain.startsWith("xn--") && !domain.contains(".xn--")) {
        return domain;
    }
    return nativeDomainToUnicode(domain) ?? domain;
}

function isForbiddenHost(c: uint32): boolean {
    return (
        c === 0 ||
        c === 9 ||
        c === 10 ||
        c === 13 ||
        c === 0x20 ||
        c === char("#").code ||
        c === char("/").code ||
        c === char(":").code ||
        c === char("<").code ||
        c === char(">").code ||
        c === char("?").code ||
        c === char("@").code ||
        c === char("[").code ||
        c === char("\\").code ||
        c === char("]").code ||
        c === char("^").code ||
        c === char("|").code
    );
}

function isForbiddenDomain(c: uint32): boolean {
    return isForbiddenHost(c) || c < 0x20 || c === char("%").code || c === 0x7f;
}

function isPlainDomain(domain: string): boolean {
    for (const c of domain) {
        if (c.code > 0x7f) {
            return false;
        }
    }
    return true;
}

function toAscii(domain: string): string | null {
    if (isPlainDomain(domain)) {
        const lower = domain.toLowercase();
        if (!lower.startsWith("xn--") && !lower.contains(".xn--")) {
            return lower;
        }
    }
    if (domain.contains("\x00")) {
        return null;
    }
    return nativeDomainToAscii(domain);
}

function bracketed(input: Slice<uint32>): string | null {
    if (input.len() < 2 || input[input.len() - 1] !== char("]").code) {
        return null;
    }
    return parseIpv6(input.slice(1, input.len() - 1));
}

function opaqueName(input: Slice<uint32>): string | null {
    let bytes: uint8[] = [];
    for (const c of input) {
        if (isForbiddenHost(c)) {
            return null;
        }
        addEncoded(bytes, c, controlSet);
    }
    return textOfBytes(bytes);
}

function encodedDomain(input: Slice<uint32>): string | null {
    let bytes: uint8[] = [];
    for (const c of input) {
        addUtf8(bytes, c);
    }
    const domain = toAscii(decodeText(bytes));
    if (domain === null || domain.isEmpty()) {
        return null;
    }
    for (const c of domain) {
        if (isForbiddenDomain(c.code)) {
            return null;
        }
    }
    return endsInNumber(domain.toBytes()) ? parseIpv4(domain) : domain;
}

function domainName(input: Slice<uint32>): string | null {
    let bytes: uint8[] = [];
    bytes.reserve(input.len());
    for (const c of input) {
        if (c === char("%").code || c > 0x7f) {
            return encodedDomain(input);
        }
        if (isForbiddenDomain(c)) {
            return null;
        }
        bytes.push(uint8(c >= char("A").code && c <= char("Z").code ? c + 32 : c));
    }
    const domain = textOfBytes(bytes);
    if ((domain.startsWith("xn--") || domain.contains(".xn--")) && nativeDomainToAscii(domain) === null) {
        return null;
    }
    return endsInNumber(bytes) ? parseIpv4(domain) : domain;
}

// The host in its written form, or null if the text is no host. An opaque host is one of a scheme that is not special.
export function parseHost(input: Slice<uint32>, opaque: boolean): string | null {
    if (input.len() > 0 && input[0] === char("[").code) {
        return bracketed(input);
    }
    if (opaque) {
        return opaqueName(input);
    }
    if (input.len() === 0) {
        return null;
    }
    return domainName(input);
}
