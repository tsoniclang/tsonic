import { isEmpty, toLowercase } from "../text";
export function encodingName(encoding: string): string {
    const name = encoding.toLowercase();
    if (name === "utf8" || name === "utf-8") {
        return "utf8";
    }
    if (name === "utf16le" || name === "utf-16le" || name === "ucs2" || name === "ucs-2") {
        return "utf16le";
    }
    if (name === "base64" || name === "base64url" || name === "hex" || name === "ascii") {
        return name;
    }
    if (name === "latin1" || name === "binary") {
        return "latin1";
    }
    return "";
}

export function normalizeEncoding(encoding: string): string {
    const name = encodingName(encoding);
    if (!name.isEmpty()) {
        return name;
    }
    throw new Error("ERR_UNKNOWN_ENCODING: Unknown encoding: " + encoding);
}
