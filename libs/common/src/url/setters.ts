import { after, isEmpty, join, slice, split, start as textStart } from "../text";
// Owns the changes of a parsed URL, as the setters of the URL Standard make them.
import { cleaned, portColon, portNumber, schemeLength, schemeText } from "./authority";
import { parseHost } from "./address";
import { encodeText, querySet, specialQuerySet, userinfoSet } from "./percent";
import { parseFragment, parsePath } from "./path";
import { defaultPort, includesCredentials, isSpecial, UrlRecord } from "./record";

function canHaveCredentials(url: UrlRecord): boolean {
    const host = url.host;
    return host !== null && host !== "" && url.scheme !== "file";
}

export function setProtocol(url: mut<UrlRecord>, value: string): void {
    const input = cleaned(value + ":", false);
    const length = schemeLength(input);
    if (length === 0) {
        return;
    }
    const scheme = schemeText(input, length);
    if (isSpecial(url.scheme) !== isSpecial(scheme)) {
        return;
    }
    if (scheme === "file" && (includesCredentials(url) || url.port !== null)) {
        return;
    }
    const host = url.host;
    if (url.scheme === "file" && host !== null && host === "") {
        return;
    }
    url.scheme = scheme;
    const standard = defaultPort(url.scheme);
    const port = url.port;
    if (standard !== null && port !== null && standard === port) {
        url.port = null;
    }
}

export function setUsername(url: mut<UrlRecord>, value: string): void {
    if (canHaveCredentials(url)) {
        url.username = encodeText(value, userinfoSet);
    }
}

export function setPassword(url: mut<UrlRecord>, value: string): void {
    if (canHaveCredentials(url)) {
        url.password = encodeText(value, userinfoSet);
    }
}

// The leading digits of a port. Without digits, or with a number that is too large, nothing changes.
function setPortDigits(url: mut<UrlRecord>, input: Slice<uint32>): void {
    let end: uint32 = 0;
    while (end < input.len() && input[end] >= char("0").code && input[end] <= char("9").code) {
        end += 1;
    }
    if (end === 0) {
        return;
    }
    const port = portNumber(input.slice(0, end));
    if (port < 0) {
        return;
    }
    const standard = defaultPort(url.scheme);
    url.port = standard !== null && standard === port ? null : port;
}

export function setPort(url: mut<UrlRecord>, value: string): void {
    if (!canHaveCredentials(url)) {
        return;
    }
    if (value === "") {
        url.port = null;
    } else {
        setPortDigits(url, cleaned(value, false));
    }
}

function hostEnd(url: UrlRecord, input: Slice<uint32>): uint32 {
    const special = isSpecial(url.scheme);
    let end: uint32 = 0;
    while (
        end < input.len() &&
        input[end] !== char("/").code &&
        input[end] !== char("?").code &&
        input[end] !== char("#").code &&
        !(special && input[end] === char("\\").code)
    ) {
        end += 1;
    }
    return end;
}

function setFileHost(url: mut<UrlRecord>, input: Slice<uint32>): void {
    if (input.len() === 0) {
        url.host = "";
        return;
    }
    const host = parseHost(input, false);
    if (host === null) {
        return;
    }
    url.host = host === "localhost" ? "" : host;
}

// For host and, with `nameOnly`, hostname.
export function setHost(url: mut<UrlRecord>, value: string, nameOnly: boolean): void {
    if (url.opaque !== null) {
        return;
    }
    const all = cleaned(value, false);
    const input = all.slice(0, hostEnd(url, all));
    if (url.scheme === "file") {
        setFileHost(url, input);
        return;
    }
    const special = isSpecial(url.scheme);
    const colon = portColon(input);
    const ported = colon < input.len();
    if (ported && (nameOnly || colon === 0)) {
        return;
    }
    if (colon === 0) {
        if (!special && !includesCredentials(url) && url.port === null) {
            url.host = "";
        }
        return;
    }
    const host = parseHost(input.slice(0, colon), !special);
    if (host === null) {
        return;
    }
    url.host = host;
    if (ported) {
        setPortDigits(url, input.slice(colon + 1));
    }
}

export function setPathname(url: mut<UrlRecord>, value: string): void {
    if (url.opaque !== null) {
        return;
    }
    const input = cleaned(value, false);
    const special = isSpecial(url.scheme);
    url.segments.clear();
    if (input.len() === 0) {
        if (special || url.host === null) {
            url.segments.push(47);
        }
        return;
    }
    const slash = input[0] === char("/").code || (special && input[0] === char("\\").code);
    parsePath(url, input, slash ? 1 : 0, true);
}

export function setHash(url: mut<UrlRecord>, value: string): void {
    if (value === "") {
        url.fragment = null;
        return;
    }
    const input = cleaned(value, false);
    const start: uint32 = input.len() > 0 && input[0] === char("#").code ? 1 : 0;
    parseFragment(url, input, start);
}

export function setSearch(url: mut<UrlRecord>, value: string): void {
    if (value.isEmpty()) {
        url.query = null;
        return;
    }
    const start = value.after(value.textStart(), "?") ?? value.textStart();
    const text = value.slice(start).split("\t").join("").split("\r").join("").split("\n").join("");
    url.query = encodeText(text, isSpecial(url.scheme) ? specialQuerySet : querySet);
}
