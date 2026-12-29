import { toLowercase, trim } from "../text";
// Owns the labels of the encodings that TextDecoder offers.

// The canonical name for a label, or null. Labels are those of the Encoding Standard for the encodings that are offered.
export function encodingOf(label: string): string | null {
    const name = label.trim().toLowercase();
    if (
        name === "utf-8" ||
        name === "utf8" ||
        name === "unicode-1-1-utf-8" ||
        name === "unicode11utf8" ||
        name === "unicode20utf8" ||
        name === "x-unicode20utf8"
    ) {
        return "utf-8";
    }
    if (
        name === "utf-16le" ||
        name === "utf-16" ||
        name === "ucs-2" ||
        name === "unicode" ||
        name === "csunicode" ||
        name === "iso-10646-ucs-2" ||
        name === "unicodefeff"
    ) {
        return "utf-16le";
    }
    if (name === "utf-16be" || name === "unicodefffe") {
        return "utf-16be";
    }
    if (
        name === "windows-1252" ||
        name === "latin1" ||
        name === "iso-8859-1" ||
        name === "iso8859-1" ||
        name === "ascii" ||
        name === "us-ascii" ||
        name === "cp1252" ||
        name === "x-cp1252" ||
        name === "l1" ||
        name === "iso_8859-1" ||
        name === "iso-ir-100" ||
        name === "iso88591" ||
        name === "iso_8859-1:1987" ||
        name === "csisolatin1" ||
        name === "ibm819" ||
        name === "cp819" ||
        name === "ansi_x3.4-1968"
    ) {
        return "windows-1252";
    }
    return null;
}
