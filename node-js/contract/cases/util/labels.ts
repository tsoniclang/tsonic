import { Buffer } from "node:buffer";
import { TextDecoder } from "node:util";
import { stdout } from "node:process";

function checkCanonical(label: string, bytes: uint8[], expectedEncoding: string, expected: string): void {
    let decoder = new TextDecoder(label, false, false);
    if (decoder.encoding !== expectedEncoding) {
        throw new Error("canonical encoding for " + label);
    }
    const actual = decoder.decode(bytes, false);
    if (actual !== expected) {
        throw new Error("decoded value for " + label);
    }
}

function badLabel(label: string): void {
    try {
        const decoder = new TextDecoder(label, null, null);
        throw new Error("accepted label " + decoder.encoding);
    } catch (error) {
        const expected = `ERR_ENCODING_NOT_SUPPORTED: The "${label}" encoding is not supported`;
        if (error.message !== expected) throw move(error);
    }
}

export function main(): void {
    badLabel("");
    badLabel("nonsense");
    const leBytes: uint8[] = [0x61, 0];
    checkCanonical("utf-16le", leBytes, "utf-16le", "a");

    const beBytes: uint8[] = [0x00, 0x61];
    checkCanonical("utf-16be", beBytes, "utf-16be", "a");

    const windowsBytes: uint8[] = [0x80];
    checkCanonical("ascii", windowsBytes, "windows-1252", "€");
    checkCanonical("latin1", windowsBytes, "windows-1252", "€");
    checkCanonical("windows-1252", windowsBytes, "windows-1252", "€");

    let fatal = new TextDecoder("utf-8", true, false);
    const pending: uint8[] = [0xe2];
    const first = fatal.decode(pending, true);
    if (first !== "") {
        throw new Error("expected empty stream decode");
    }

    let threw = false;
    try {
        fatal.decode();
    } catch (error) {
        if (!error.message.startsWith("ERR_ENCODING_INVALID_ENCODED_DATA:")) {
            throw move(error);
        }
        threw = true;
    }
    if (!threw) {
        throw new Error("expected ERR_ENCODING_INVALID_ENCODED_DATA");
    }

    const shortBytes: uint8[] = [1];
    const longBytes: uint8[] = [1, 2];
    if (Buffer.equals(shortBytes, longBytes)) {
        throw new Error("prefix bytes must not be equal");
    }

    stdout().write("decoder-labels ok\n");
}
