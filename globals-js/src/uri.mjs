export function nativeEncodeURI(text) {
    return encodeURI(text);
}

export function nativeDecodeURI(text) {
    return decodeURI(text);
}

export function nativeEscape(text) {
    return escape(text);
}

export function nativeUnescape(text) {
    const result = unescape(text);
    if (!result.isWellFormed()) throw new Error("URI malformed");
    return result;
}
