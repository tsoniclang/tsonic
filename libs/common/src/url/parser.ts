// Owns the states of the URL Standard before the path: scheme, relative URLs and file.
import { cleaned, parseAuthority, schemeLength, schemeText, skipSlashes } from "./authority";
import { parseHost } from "./address";
import {
    hasDrive,
    parseFragment,
    parseOpaquePath,
    parsePath,
    parsePathStart,
    parseQuery,
    parseSuffix,
    shortenPath,
    startsWithDriveLetter,
} from "./path";
import { isSpecial, UrlRecord, originText, pathText } from "./record";

function at(input: Slice<uint32>, i: uint32): uint32 {
    return i < input.len() ? input[i] : 0;
}

function isSlash(c: uint32, special: boolean): boolean {
    return c === char("/").code || (special && c === char("\\").code);
}

// A URL without a scheme, or with that of its base and without "//", for a base that is not a file.
function parseRelative(url: mut<UrlRecord>, base: UrlRecord, input: Slice<uint32>, start: uint32): boolean {
    const special = isSpecial(url.scheme);
    const c = at(input, start);
    const slash = start < input.len() && isSlash(c, special);
    if (slash && special && isSlash(at(input, start + 1), true)) {
        return parseAuthority(url, input, skipSlashes(input, start + 2));
    }
    if (slash && at(input, start + 1) === char("/").code) {
        return parseAuthority(url, input, start + 2);
    }
    url.username = base.username;
    url.password = base.password;
    url.host = base.host;
    url.port = base.port;
    if (slash) {
        parsePath(url, input, start + 1, false);
        return true;
    }
    url.segments = [...base.segments];
    if (start >= input.len()) {
        url.query = base.query;
    } else if (c === char("?").code) {
        parseQuery(url, input, start + 1);
    } else if (c === char("#").code) {
        url.query = base.query;
        parseFragment(url, input, start + 1);
    } else {
        shortenPath(url);
        parsePath(url, input, start, false);
    }
    return true;
}

function parseFileHost(url: mut<UrlRecord>, input: Slice<uint32>, start: uint32): boolean {
    let end = start;
    while (
        end < input.len() &&
        !isSlash(input[end], true) &&
        input[end] !== char("?").code &&
        input[end] !== char("#").code
    ) {
        end += 1;
    }
    if (end - start === 2 && startsWithDriveLetter(input, start)) {
        parsePath(url, input, start, false);
        return true;
    }
    if (end > start) {
        const host = parseHost(input.slice(start, end), false);
        if (host === null) {
            return false;
        }
        url.host = host === "localhost" ? "" : host;
    }
    parsePathStart(url, input, end);
    return true;
}

function parseFileSlash(url: mut<UrlRecord>, base: UrlRecord | null, input: Slice<uint32>, start: uint32): boolean {
    if (start < input.len() && isSlash(input[start], true)) {
        return parseFileHost(url, input, start + 1);
    }
    if (base !== null && base.scheme === "file") {
        url.host = base.host;
        if (!startsWithDriveLetter(input, start) && hasDrive(base.segments)) {
            url.segments.push(47);
            url.segments.push(base.segments[1]);
            url.segments.push(58);
        }
    }
    parsePath(url, input, start, false);
    return true;
}

// A file URL that is relative to a file URL and does not begin with a slash.
function parseInFolder(url: mut<UrlRecord>, base: UrlRecord, input: Slice<uint32>, start: uint32): void {
    url.host = base.host;
    url.segments = [...base.segments];
    url.query = base.query;
    if (start >= input.len()) {
        return;
    }
    const c = input[start];
    if (c === char("#").code) {
        parseFragment(url, input, start + 1);
        return;
    }
    url.query = null;
    if (c === char("?").code) {
        parseQuery(url, input, start + 1);
        return;
    }
    if (startsWithDriveLetter(input, start)) {
        url.segments.clear();
    } else {
        shortenPath(url);
    }
    parsePath(url, input, start, false);
}

function parseFile(url: mut<UrlRecord>, base: UrlRecord | null, input: Slice<uint32>, start: uint32): boolean {
    url.host = "";
    if (start < input.len() && isSlash(input[start], true)) {
        return parseFileSlash(url, base, input, start + 1);
    }
    if (base !== null && base.scheme === "file") {
        parseInFolder(url, base, input, start);
    } else {
        parsePath(url, input, start, false);
    }
    return true;
}

// A URL that has a scheme, from the character after ':'.
function parseAbsolute(url: mut<UrlRecord>, base: UrlRecord | null, input: Slice<uint32>, start: uint32): boolean {
    if (url.scheme === "file") {
        return parseFile(url, base, input, start);
    }
    const doubled = at(input, start) === char("/").code && at(input, start + 1) === char("/").code;
    if (isSpecial(url.scheme)) {
        if (base !== null && base.scheme === url.scheme && !doubled) {
            return parseRelative(url, base, input, start);
        }
        return parseAuthority(url, input, skipSlashes(input, start));
    }
    if (doubled) {
        return parseAuthority(url, input, start + 2);
    }
    if (at(input, start) === char("/").code) {
        parsePath(url, input, start + 1, false);
    } else {
        parseOpaquePath(url, input, start);
    }
    return true;
}

function withoutScheme(base: UrlRecord, input: Slice<uint32>): UrlRecord | null {
    let url = new UrlRecord(base.scheme);
    const opaque = base.opaque;
    if (opaque !== null) {
        if (at(input, 0) !== char("#").code) {
            return null;
        }
        url.opaque = opaque;
        url.query = base.query;
        parseSuffix(url, input, 0);
        return move(url);
    }
    const parsed = base.scheme === "file" ? parseFile(url, base, input, 0) : parseRelative(url, base, input, 0);
    return parsed ? move(url) : null;
}

export function parseUrl(text: string, base: UrlRecord | null): UrlRecord | null {
    const input = cleaned(text, true);
    const length = schemeLength(input);
    if (length === 0) {
        return base === null ? null : withoutScheme(base, input);
    }
    let url = new UrlRecord(schemeText(input, length));
    if (!parseAbsolute(url, base, input, length + 1)) {
        return null;
    }
    return move(url);
}

export function required(input: string, base: UrlRecord | null): UrlRecord {
    const parsed = parseUrl(input, base);
    if (parsed === null) {
        throw new Error("ERR_INVALID_URL: Invalid URL");
    }
    return move(parsed);
}

export function relative(input: string, base: string): boolean {
    const parsed = parseUrl(base, null);
    return parsed !== null && parseUrl(input, parsed) !== null;
}

export function origin(url: UrlRecord): string {
    if (url.scheme === "blob") {
        const inner = parseUrl(pathText(url), null);
        if (inner !== null && (inner.scheme === "http" || inner.scheme === "https")) {
            return originText(inner);
        }
    }
    return originText(url);
}
