// Owns the path, query and fragment states of the URL Standard.
import { addEncoded, controlSet, fragmentSet, pathSet, querySet, specialQuerySet, textOfBytes } from "./percent";
import { isSpecial, UrlRecord } from "./record";

function at(input: Slice<uint32>, i: uint32): uint32 {
    return i < input.count ? input[i] : 0;
}

function isAlpha(c: uint32): boolean {
    return (c >= char("a").code && c <= char("z").code) || (c >= char("A").code && c <= char("Z").code);
}

export function startsWithDriveLetter(input: Slice<uint32>, i: uint32): boolean {
    if (i >= input.count || input.count - i < 2 || !isAlpha(input[i])) return false;
    if (input[i + 1] !== char(":").code && input[i + 1] !== char("|").code) return false;
    if (input.count - i === 2) return true;
    const next = input[i + 2];
    return next === char("/").code || next === char("\\").code || next === char("?").code || next === char("#").code;
}

// The first segment starts with a slash. A normalized drive is "/C:".
export function hasDrive(segments: Slice<uint8>): boolean {
    return segments.count >= 3 && isAlpha(uint32(segments[1])) && segments[2] === 58
        && (segments.count === 3 || segments[3] === 47);
}

export function shortenPath(url: mut<UrlRecord>): void {
    if (url.scheme === "file" && url.segments.count === 3 && hasDrive(url.segments)) return;
    while (true) {
        const last = url.segments.pop();
        if (last === null || last === 47) return;
    }
}

// Recognize one or two literal or escaped dots before encoding the segment.
function dots(segment: Slice<uint32>): uint32 {
    if (segment.count > 6) return 0;
    let count: uint32 = 0;
    let at: uint32 = 0;
    while (at < segment.count && count < 2) {
        if (segment[at] === char(".").code) at += 1;
        else if (segment.count - at >= 3 && segment[at] === char("%").code && segment[at + 1] === char("2").code
            && (segment[at + 2] | 32) === char("e").code) at += 3;
        else return 0;
        count += 1;
    }
    return at === segment.count ? count : 0;
}

function addSegment(url: mut<UrlRecord>, segment: Slice<uint32>, slash: boolean): void {
    const count = dots(segment);
    if (count !== 0) {
        if (count === 2) shortenPath(url);
        if (!slash) url.segments.add(47);
        return;
    }
    url.segments.add(47);
    if (url.segments.count === 1 && url.scheme === "file" && segment.count === 2
        && isAlpha(segment[0]) && segment[1] === char("|").code) {
        url.segments.add(uint8(segment[0]));
        url.segments.add(58);
        return;
    }
    for (const c of segment) addEncoded(url.segments, c, pathSet);
}

export function parseFragment(url: mut<UrlRecord>, input: Slice<uint32>, start: uint32): void {
    let out: uint8[] = [];
    out.reserve(input.count - start);
    for (let i = start; i < input.count; i += 1) addEncoded(out, input[i], fragmentSet);
    url.fragment = textOfBytes(out);
}

export function parseQuery(url: mut<UrlRecord>, input: Slice<uint32>, start: uint32): void {
    const set = isSpecial(url.scheme) ? specialQuerySet : querySet;
    let out: uint8[] = [];
    out.reserve(input.count - start);
    let i = start;
    while (i < input.count && input[i] !== char("#").code) {
        addEncoded(out, input[i], set);
        i += 1;
    }
    url.query = textOfBytes(out);
    if (i < input.count) parseFragment(url, input, i + 1);
}

// Reads what follows a path: nothing, a query or a fragment.
export function parseSuffix(url: mut<UrlRecord>, input: Slice<uint32>, i: uint32): void {
    if (at(input, i) === char("?").code) parseQuery(url, input, i + 1);
    else if (at(input, i) === char("#").code) parseFragment(url, input, i + 1);
}

// The segments from `start`. With `whole`, as for the setter of pathname, ? and # belong to the path.
export function parsePath(url: mut<UrlRecord>, input: Slice<uint32>, start: uint32, whole: boolean): void {
    const special = isSpecial(url.scheme);
    let first = start;
    if (url.segments.count === 0) url.segments.reserve(input.count - start);
    let i = start;
    while (true) {
        const c = at(input, i);
        const end = i >= input.count || (!whole && (c === char("?").code || c === char("#").code));
        const slash = i < input.count && (c === char("/").code || (special && c === char("\\").code));
        if (end || slash) {
            addSegment(url, input.slice(first, i), slash);
            if (slash) first = i + 1;
        }
        if (end) break;
        i += 1;
    }
    parseSuffix(url, input, i);
}

// The path start state: what follows the authority.
export function parsePathStart(url: mut<UrlRecord>, input: Slice<uint32>, start: uint32): void {
    const c = at(input, start);
    if (isSpecial(url.scheme)) {
        const slash = c === char("/").code || c === char("\\").code;
        parsePath(url, input, slash ? start + 1 : start, false);
        return;
    }
    if (c === char("?").code || c === char("#").code) parseSuffix(url, input, start);
    else if (start < input.count) parsePath(url, input, c === char("/").code ? start + 1 : start, false);
}

export function parseOpaquePath(url: mut<UrlRecord>, input: Slice<uint32>, start: uint32): void {
    let out: uint8[] = [];
    let i = start;
    while (i < input.count && input[i] !== char("?").code && input[i] !== char("#").code) {
        const next = at(input, i + 1);
        if (input[i] === char(" ").code && (next === char("?").code || next === char("#").code)) addEncoded(out, char(" ").code, fragmentSet);
        else addEncoded(out, input[i], controlSet);
        i += 1;
    }
    url.opaque = textOfBytes(out);
    parseSuffix(url, input, i);
}
