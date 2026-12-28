import { foreign, order } from "./fault.mjs";

// A place between two characters of a text, counted in units of UTF-16. It never changes.
class Position {
    constructor(text, at) {
        this.text = text;
        this.at = at;
    }
}

export function startOf(text) { return new Position(text, 0); }
export function endOf(text) { return new Position(text, text.length); }

// The number of a place that has to belong to `text`.
export function placeIn(text, position, operation, site, start, end) {
    if (position.text !== text) foreign(operation, site, start, end);
    return position.at;
}

// `from` is a number of `placeIn`, or 0.
export function findText(text, part, from) {
    const at = text.indexOf(part, from);
    return at < 0 ? null : new Position(text, at);
}

export function findLast(text, part) {
    const at = text.lastIndexOf(part);
    return at < 0 ? null : new Position(text, at);
}

export function afterText(position, part) {
    return position.text.startsWith(part, position.at) ? new Position(position.text, position.at + part.length) : null;
}

export function codeAt(position) { return position.at === position.text.length ? null : position.text.codePointAt(position.at); }

// A split exists only between the two halves of an actual pair.
function insidePair(text, at) {
    return (text.charCodeAt(at - 1) & 0xfc00) === 0xd800 && (text.charCodeAt(at) & 0xfc00) === 0xdc00;
}

export function nextPlace(position) {
    const { text, at } = position;
    if (at === text.length) return null;
    return new Position(text, at + (insidePair(text, at + 1) ? 2 : 1));
}

export function previousPlace(position) {
    const { text, at } = position;
    if (at === 0) return null;
    return new Position(text, at - (insidePair(text, at - 1) ? 2 : 1));
}

// The part between two numbers of `placeIn`.
export function sliceText(text, from, to, operation, site, start, end) {
    if (to < from) order(operation, site, start, end);
    return text.slice(from, to);
}

// The place with a number in UTF-16, or null inside of a character and behind the end.
export function placeAt(text, at) {
    if (at > text.length || insidePair(text, at)) return null;
    return new Position(text, at);
}

function byteWidth(scalar) {
    return scalar < 0x80 ? 1 : scalar < 0x800 ? 2 : scalar < 0x10000 ? 3 : 4;
}

export function byteOffset(text, position, operation, site, start, end) {
    const stop = placeIn(text, position, operation, site, start, end);
    let bytes = 0;
    for (let at = 0; at < stop;) {
        const width = byteWidth(text.codePointAt(at));
        bytes += width;
        at += width === 4 ? 2 : 1;
    }
    return bytes;
}

export function placeAtByte(text, bytes) {
    let at = 0;
    while (bytes > 0 && at < text.length) {
        const width = byteWidth(text.codePointAt(at));
        bytes -= width;
        at += width === 4 ? 2 : 1;
    }
    return bytes === 0 ? new Position(text, at) : null;
}
