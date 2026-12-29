export function unitLength(text) { return text.length; }

export function scalarAt(text, offset) {
    if (offset >= text.length) return null;
    const code = text.codePointAt(offset);
    return code >= 0xd800 && code <= 0xdfff ? null : code;
}

export function sliceUnits(text, first, last) { return text.slice(first, last); }
export function scalarText(code) { return String.fromCodePoint(code); }
