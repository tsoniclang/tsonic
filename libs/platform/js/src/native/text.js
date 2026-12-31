export function unitLength(text) { return text.length; }

export function scalarAt(text, offset) {
    if (offset >= text.length) return null;
    const code = text.codePointAt(offset);
    return code >= 0xd800 && code <= 0xdfff ? null : code;
}

function interior(text, at) {
    const unit = text.charCodeAt(at);
    return unit >= 0xdc00 && unit <= 0xdfff;
}

export function sliceUnits(text, first, last) {
    if (first > last || last > text.length || interior(text, first) || interior(text, last)) {
        throw new Error("The index is out of range");
    }
    return text.slice(first, last);
}

export function scalarText(code) {
    if (code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) {
        throw new Error("The value is not a Unicode scalar");
    }
    return String.fromCodePoint(code);
}
