import { startsWith, toBytes } from "common:text";
import { TextDecodeOptions } from "js:text";
import { TextDecoderOptions } from "js:text";
import { TextDecoder } from "js:text";
import { stripVTControlCharacters } from "node:util";
import { stdout } from "node:process";

function expectCode(run: () => void, prefix: string, label: string): void {
    try {
        run();
    } catch (error) {
        if (error.message.startsWith(prefix)) {
            stdout().write(label + "\n");
            return;
        }
        throw move(error);
    }
    throw new Error("expected error: " + label);
}

export function main(): void {
    let spaced = new TextDecoder(" UTF8 ");
    let japanese = new TextDecoder("shift_jis");
    const letter: uint8[] = [130, 160];
    if (spaced.encoding !== "utf-8" || japanese.encoding !== "shift_jis" || japanese.decode(letter) !== "あ") {
        throw new Error("platform labels");
    }
    const plain = stripVTControlCharacters("\u001b[31mred\u001b[39m plain");
    if (plain !== "red plain") throw new Error("vt");
    stdout().write(plain + "\n");

    const osc = stripVTControlCharacters("a\u001b]0;title\u0007b");
    if (osc !== "ab") throw new Error("osc");
    stdout().write(osc + "\n");

    let decoder = new TextDecoder("utf-8", fatalOptions());
    if (decoder.encoding !== "utf-8" || !decoder.fatal || decoder.ignoreBOM) {
        throw new Error("decoder options");
    }
    const first: uint8[] = [0xe2];
    const second: uint8[] = [0x82];
    const third: uint8[] = [0xac];
    const a = decoder.decode(first, chunkOptions());
    const b = decoder.decode(second, chunkOptions());
    const c = decoder.decode(third);
    if (a !== "" || b !== "" || c !== "€") throw new Error("chunked decode");
    stdout().write(c + "\n");

    const encoded = "A€".toBytes();
    if (encoded.len() !== 4 || encoded[0] !== 0x41 || encoded[1] !== 0xe2
        || encoded[2] !== 0x82 || encoded[3] !== 0xac) {
        throw new Error("encode");
    }
    stdout().write("encoded\n");

    const replacement = "\uFFFD".toBytes();
    if (replacement.len() !== 3 || replacement[0] !== 0xef
        || replacement[1] !== 0xbf || replacement[2] !== 0xbd) {
        throw new Error("replacement encode");
    }
    stdout().write("replacement\n");

    expectCode(() => {
        let bad = new TextDecoder("bogus");
        if (bad.encoding === "") throw new Error("unreachable");
    }, "ERR_INVALID_ARG_VALUE:", "unknown-label");

    expectCode(() => {
        let strict = new TextDecoder("utf-8", fatalOptions());
        const invalid: uint8[] = [0xff];
        strict.decode(invalid);
    },
        "ERR_ENCODING_INVALID:", "fatal");
}

function fatalOptions(): TextDecoderOptions {
    let options = new TextDecoderOptions();
    options.fatal = true;
    return move(options);
}

function chunkOptions(): TextDecodeOptions {
    let options = new TextDecodeOptions();
    options.stream = true;
    return move(options);
}
