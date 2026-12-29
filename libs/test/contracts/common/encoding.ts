import { fromBytes, toBytes } from "common:text";
import { encodeBytes, decodeText } from "./text/base64";
import {
    decodeBytes,
    NativeDecoder,
    byteLengthText,
    encodeText,
    transcodeBytes,
    isAsciiBytes,
    isUtf8Bytes,
} from "./buffer";
import { nativeDomainToAscii, nativeDomainToUnicode } from "./url/host";

function binary(): void {
    const bytes: uint8[] = [251, 255];
    if (encodeBytes(bytes, false) !== "+/8=" || encodeBytes(bytes, true) !== "-_8") {
        throw new Error("alphabet");
    }
    const a = decodeText(" +/8=\r\n", false);
    if (a === null || a.len() !== 2 || a[0] !== 251 || a[1] !== 255) {
        throw new Error("padding");
    }
    if (decodeText("x", false) !== null || decodeText("-_9", true) !== null || decodeText("-_8=", true) !== null) {
        throw new Error("tail");
    }
    if (encodeText("!+_8=discard", "BASE64URL").len() !== 2) {
        throw new Error("forgiving");
    }
    if (encodeText("4a5", "hex").len() !== 1 || encodeText("az", "hex").len() !== 0) {
        throw new Error("hex");
    }
    if (byteLengthText("😀", "UCS-2") !== 4 || byteLengthText("😀", "binary") !== 1) {
        throw new Error("units");
    }
    const raw = encodeText("a😀", "utf16le");
    if (raw.len() !== 6 || raw[3] !== 0xd8 || raw[5] !== 0xde) {
        throw new Error("pair");
    }
    const result = transcodeBytes(raw, "utf16le", "utf8");
    if ((fromBytes(result) ?? "") !== "a😀" || isAsciiBytes(result) || !isUtf8Bytes(result)) {
        throw new Error("utf8");
    }
    if (isUtf8Bytes(bytes) || !isAsciiBytes("az".toBytes())) {
        throw new Error("validation");
    }
    let refused = false;
    try {
        transcodeBytes(bytes, "utf8", "ucs2");
    } catch {
        refused = true;
    }
    if (!refused) {
        throw new Error("invalid input");
    }
}

function domain(input: string, expected: string): void {
    if ((nativeDomainToAscii(input) ?? "!") !== expected) {
        throw new Error(input);
    }
}

export function main(): void {
    binary();
    const bytes: uint8[] = [0xc1, 0xe2];
    if (
        decodeBytes(bytes, "hex") !== "c1e2" ||
        decodeBytes(bytes, "ascii") !== "Ab" ||
        decodeBytes(bytes, "binary") !== "Áâ" ||
        decodeBytes(bytes, "utf8") !== "��"
    ) {
        throw new Error("file");
    }
    let decoder = new NativeDecoder("utf16le");
    const begin: uint8[] = [61, 216, 0];
    const end: uint8[] = [222, 1];
    if (decoder.read(begin, false) !== "" || decoder.read(end, true) !== "😀") {
        throw new Error("split pair");
    }
    let base = new NativeDecoder("base64");
    if (base.read(bytes, false) !== "" || base.read(end, true) !== "weLeAQ==") {
        throw new Error("carry");
    }
    domain("faß.de", "xn--fa-hia.de");
    domain("ＦＯＯ。ＥＸＡＭＰＬＥ", "foo.example");
    domain("bu\u0308cher.", "xn--bcher-kva.");
    if ((nativeDomainToUnicode("xn--bcher-kva") ?? "") !== "bücher") {
        throw new Error("Unicode");
    }
    if (nativeDomainToAscii("xn--0") !== null || nativeDomainToUnicode("xn--u-ccb") !== null) {
        throw new Error("ACE");
    }
    if (nativeDomainToAscii("\u0301a") !== null || nativeDomainToAscii("a\u200cb") !== null) {
        throw new Error("context");
    }
    if (nativeDomainToAscii("אa") !== null || nativeDomainToAscii("א1١") !== null) {
        throw new Error("direction");
    }
}
