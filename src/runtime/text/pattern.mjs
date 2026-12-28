import { group } from "./fault.mjs";
import { placeAt } from "./position.mjs";

// A pattern is a `RegExp` with the flags `d`, `g` and `u`, and a match is the array that its `exec` gives. The place in the
// pattern is set immediately before each `exec` and not read later, so any number of searches can use one pattern.
export function search(pattern, text, from) {
    pattern.lastIndex = from;
    return pattern.exec(text);
}

const endAt = match => match.index + match[0].length;
// Where the next search begins. Behind an empty match it is one character further.
function beyond(match) {
    const at = endAt(match);
    return match[0] === "" && at < match.input.length && match.input.codePointAt(at) > 0xffff ? at + 2 : match[0] === "" ? at + 1 : at;
}

export function* matches(pattern, text) {
    let at = 0;
    while (at <= text.length) {
        const match = search(pattern, text, at);
        if (match === null) return;
        at = beyond(match);
        yield match;
    }
}

export function swap(text, pattern, by) {
    const match = search(pattern, text, 0);
    return match === null ? text : text.slice(0, match.index) + by + text.slice(endAt(match));
}

export function rewrite(text, pattern, by) {
    const match = search(pattern, text, 0);
    if (match === null) return text;
    const at = match.index, end = endAt(match);
    return text.slice(0, at) + by(match) + text.slice(end);
}

export function swapAll(text, pattern, by) { return rewriteAll(text, pattern, () => by); }

export function rewriteAll(text, pattern, by) {
    let result = "", kept = 0;
    for (const match of matches(pattern, text)) {
        const at = match.index, end = endAt(match);
        result += text.slice(kept, at) + by(match);
        kept = end;
    }
    return kept === 0 && result === "" ? text : result + text.slice(kept);
}

// The rules are those of `split` in the edition, without the groups.
export function divide(text, pattern) {
    if (text === "") return search(pattern, text, 0) === null ? [""] : [];
    const parts = [];
    let start = 0, at = 0;
    while (at < text.length) {
        const match = search(pattern, text, at);
        if (match === null || match.index >= text.length) break;
        const end = endAt(match);
        if (end === start) {
            at = beyond(match);
            continue;
        }
        parts.push(text.slice(start, match.index));
        start = at = end;
    }
    parts.push(text.slice(start));
    return parts;
}

// The place of a match is always between two characters.
export function matchStart(match) { return placeAt(match.input, match.index); }
export function matchEnd(match) { return placeAt(match.input, endAt(match)); }

function numbered(match, number, operation, site, start, end) {
    if (number >= match.length) group(operation, site, start, end);
}

const sideOf = (match, range, side) => range === undefined ? null : placeAt(match.input, range[side]);

export function groupText(match, number, operation, site, start, end) {
    numbered(match, number, operation, site, start, end);
    return match[number] ?? null;
}

export function groupStart(match, number, operation, site, start, end) {
    numbered(match, number, operation, site, start, end);
    return sideOf(match, match.indices[number], 0);
}

export function groupEnd(match, number, operation, site, start, end) {
    numbered(match, number, operation, site, start, end);
    return sideOf(match, match.indices[number], 1);
}

// A match that came from another thread has an ordinary object with the names.
function known(match, name, operation, site, start, end) {
    if (match.groups === undefined || !Object.hasOwn(match.groups, name)) group(operation, site, start, end);
}

export function namedText(match, name, operation, site, start, end) {
    known(match, name, operation, site, start, end);
    return match.groups[name] ?? null;
}

export function namedStart(match, name, operation, site, start, end) {
    known(match, name, operation, site, start, end);
    return sideOf(match, match.indices.groups[name], 0);
}

export function namedEnd(match, name, operation, site, start, end) {
    known(match, name, operation, site, start, end);
    return sideOf(match, match.indices.groups[name], 1);
}
