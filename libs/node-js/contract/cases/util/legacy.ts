import { startsWith } from "common:text";
import { TextDecodeOptions } from "js:text";
import { TextDecoderOptions } from "js:text";
import { TextDecoder } from "js:text";
import { stdout } from "node:process";

function checkSplit(label: string, canonical: string, input: Slice<uint8>, expected: string): void {
    const probe = new TextDecoder(label);
    if (probe.encoding !== canonical) {
        throw new Error("canonical encoding for " + label);
    }
    const count = input.len();
    for (let index: uint32 = 0; index <= count; index += 1) {
        let decoder = new TextDecoder(label);
        let actual = decoder.decode(input.slice(0, index), chunkOptions());
        actual += decoder.decode(input.slice(index), chunkOptions());
        actual += decoder.decode();
        if (actual !== expected) {
            throw new Error("split decode for " + label);
        }
    }
}

export function main(): void {
    const windows1251: uint8[] = [0xc0];
    checkSplit("cp1251", "windows-1251", windows1251, "А");

    const iso88597: uint8[] = [0xc1];
    checkSplit("greek", "iso-8859-7", iso88597, "Α");

    const shiftJis: uint8[] = [0x82, 0xa0];
    checkSplit("sjis", "shift_jis", shiftJis, "あ");

    const eucKr: uint8[] = [0xb0, 0xa1];
    checkSplit("ks_c_5601-1987", "euc-kr", eucKr, "가");

    const big5: uint8[] = [0xa4, 0x40];
    checkSplit("csbig5", "big5", big5, "一");

    const gb18030: uint8[] = [0xd6, 0xd0];
    checkSplit("gb18030", "gb18030", gb18030, "中");

    const iso2022jp: uint8[] = [0x1b, 0x24, 0x42, 0x24, 0x22, 0x1b, 0x28, 0x42];
    checkSplit("iso-2022-jp", "iso-2022-jp", iso2022jp, "あ");

    const incomplete: uint8[] = [0x82];
    let lenient = new TextDecoder("shift_jis");
    const pending = lenient.decode(incomplete, chunkOptions());
    if (pending !== "") {
        throw new Error("expected empty shift_jis stream decode");
    }
    const flushed = lenient.decode();
    if (flushed !== "\uFFFD") {
        throw new Error("expected U+FFFD at shift_jis flush");
    }

    let fatal = new TextDecoder("shift_jis", fatalOptions());
    let threw = false;
    try {
        const first = fatal.decode(incomplete, chunkOptions());
        if (first !== "") {
            throw new Error("expected empty fatal stream decode");
        }
        fatal.decode();
    } catch (error) {
        if (!error.message.startsWith("ERR_ENCODING_INVALID:")) {
            throw move(error);
        }
        threw = true;
    }
    if (!threw) {
        throw new Error("expected ERR_ENCODING_INVALID");
    }

    const valid = fatal.decode(shiftJis);
    if (valid !== "あ") {
        throw new Error("expected valid shift_jis after fatal error");
    }

    stdout().write("legacy labels ok\n");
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
