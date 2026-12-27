export function unitCount(text) { return text.length; }

export function unit(text, offset) {
    if (offset === text.length) return 128;
    const code = text.charCodeAt(offset);
    if (code < 128) return code;
    if (code >= 0xd800 && code <= 0xdbff) {
        const next = text.charCodeAt(offset + 1);
        if (next >= 0xdc00 && next <= 0xdfff) return 134;
    }
    return 129;
}

export function part(text, start, end) {
    return text.slice(start, end);
}

export function plainEnd(text, offset) {
    while (offset < text.length) {
        const c = text.charCodeAt(offset);
        if (c < 32 || c > 127 || c === 34 || c === 92) break;
        offset++;
    }
    return offset;
}

export function same(a, first, b, second, length) {
    for (let i = 0; i < length; i++) {
        if (a.charCodeAt(first + i) !== b.charCodeAt(second + i)) return false;
    }
    return true;
}

export function starts(text, offset, prefix) {
    return text.startsWith(prefix, offset);
}
