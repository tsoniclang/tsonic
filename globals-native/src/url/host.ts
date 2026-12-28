import { common, ICU } from "../intl/icu";
// Owns the host parser of the URL Standard.
import { endsInNumber, parseIpv4 } from "./ipv4";
import { parseIpv6 } from "./ipv6";
import { addEncoded, controlSet, decodeText, textOfBytes } from "./percent";
import { addUtf8 } from "../text/utf8";

// The ASCII form of a domain by UTS 46, or null. Only for names outside ASCII.
declare function nativeDomainToAscii(service: ICU, domain: string): string | null;
declare function nativeDomainToUnicode(service: ICU, domain: string): string | null;

// The caller passes the ASCII hostname after parsing it.
export function unicodeHost(domain: string): string {
    if (!domain.startsWith("xn--") && !domain.contains(".xn--")) return domain;
    return nativeDomainToUnicode(common(), domain) ?? domain;
}

function isForbiddenHost(c: uint32): boolean {
    return c === 0 || c === 9 || c === 10 || c === 13 || c === 0x20 || c === "#".code || c === "/".code
        || c === ":".code || c === "<".code || c === ">".code || c === "?".code || c === "@".code || c === "[".code
        || c === "\\".code || c === "]".code || c === "^".code || c === "|".code;
}

function isForbiddenDomain(c: uint32): boolean {
    return isForbiddenHost(c) || c < 0x20 || c === "%".code || c === 0x7F;
}

function isPlainDomain(domain: string): boolean {
    for (const c of domain) if (c > 0x7F) return false;
    return true;
}

function toAscii(domain: string): string | null {
    if (isPlainDomain(domain)) return domain.lower();
    if (domain.contains("\x00")) return null;
    return nativeDomainToAscii(common(), domain);
}

function bracketed(input: Slice<uint32>): string | null {
    if (input.count < 2 || input[input.count - 1] !== "]".code) return null;
    return parseIpv6(input.slice(1, input.count - 1));
}

function opaqueName(input: Slice<uint32>): string | null {
    let bytes: uint8[] = [];
    for (const c of input) {
        if (isForbiddenHost(c)) return null;
        addEncoded(bytes, c, controlSet);
    }
    return textOfBytes(bytes);
}

function encodedDomain(input: Slice<uint32>): string | null {
    let bytes: uint8[] = [];
    for (const c of input) addUtf8(bytes, c);
    const domain = toAscii(decodeText(bytes));
    if (domain === null || domain.isEmpty) return null;
    for (const c of domain) if (isForbiddenDomain(c)) return null;
    return endsInNumber(domain.toBytes()) ? parseIpv4(domain) : domain;
}

function domainName(input: Slice<uint32>): string | null {
    let bytes: uint8[] = [];
    bytes.reserve(input.count);
    for (const c of input) {
        if (c === "%".code || c > 0x7F) return encodedDomain(input);
        if (isForbiddenDomain(c)) return null;
        bytes.add(uint8(c >= "A".code && c <= "Z".code ? c + 32 : c));
    }
    const domain = textOfBytes(bytes);
    return endsInNumber(bytes) ? parseIpv4(domain) : domain;
}

// The host in its written form, or null if the text is no host. An opaque host is one of a scheme that is not special.
export function parseHost(input: Slice<uint32>, opaque: boolean): string | null {
    if (input.count > 0 && input[0] === "[".code) return bracketed(input);
    if (opaque) return opaqueName(input);
    if (input.count === 0) return null;
    return domainName(input);
}
