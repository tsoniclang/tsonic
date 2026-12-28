export function nativeAtob(data) {
    try {
        return atob(data);
    } catch {
        throw new Error("ERR_INVALID_CHARACTER: The base64 text is not valid");
    }
}

export function nativeBtoa(data) {
    try {
        return btoa(data);
    } catch {
        throw new Error("ERR_INVALID_CHARACTER: The text contains a character above 0xFF");
    }
}
