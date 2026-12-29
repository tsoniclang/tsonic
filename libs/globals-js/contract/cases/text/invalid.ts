import { startsWith } from "common:text";
import { TextDecoder, TextDecoderOptions, TextDecodeOptions } from "js:text";
import { console } from "js:console";

function expect(condition: boolean, message: string): void {
    if (!condition) {
        throw new Error(message);
    }
}

function brokenPair(): void {
    const prefix: uint8[] = [0xEF, 0xBB];
    const suffix: uint8[] = [0x41];
    const marked: uint8[] = [0xEF, 0xBB, 0xBF, 0x41];
    let stream = new TextDecodeOptions();
    stream.stream = true;
    let decoder = new TextDecoder();
    expect(decoder.decode(prefix, stream) === "", "partial BOM");
    expect(decoder.decode(suffix, stream) === "�A", "bad continuation");
    expect(decoder.decode(marked) === "\uFEFFA", "later mark");
    expect(decoder.decode(marked) === "A", "new text");
    let options = new TextDecoderOptions();
    options.fatal = true;
    let fatal = new TextDecoder("utf8", options);
    expect(fatal.decode(prefix, stream) === "", "fatal partial");
    let rejected = false;
    try { fatal.decode(suffix, stream); }
    catch (error) { rejected = error.message.startsWith("ERR_ENCODING_INVALID:"); }
    expect(rejected, "fatal continuation");
    expect(fatal.decode(marked) === "A", "fatal restart");
}

export function main(): void {
    brokenPair();
    let opts = new TextDecoderOptions();
    opts.fatal = true;
    opts.ignoreBOM = false;
    expect((opts.fatal ?? false) === true, "options fatal");
    expect((opts.ignoreBOM ?? true) === false, "options ignoreBOM");

    let d = new TextDecoder("UTF8", opts);
    expect(d.encoding === "utf-8", "canonical encoding");
    expect(d.fatal === true, "fatal option");
    expect(d.ignoreBOM === false, "ignoreBOM option");

    const invalid: uint8[] = [0xFF];
    let bad = "";
    let rejected = false;
    try {
        bad = d.decode(invalid);
    } catch (error) {
        rejected = true;
    }
    expect(rejected, "invalid byte rejected");
    expect(bad === "", "invalid byte no output");

    const clean: uint8[] = [0x41];
    let cleanText = d.decode(clean);
    expect(cleanText === "A", "clean byte after invalid");

    let dflt = new TextDecoder();
    const replacement = dflt.decode(invalid);
    expect(replacement === "\uFFFD", "default replacement");

    let split = new TextDecoder("UTF8", opts);
    const firstPart: uint8[] = [0xE2];
    const secondPart: uint8[] = [0x82, 0xAC];
    let streamOpts = new TextDecodeOptions();
    streamOpts.stream = true;
    let firstText = split.decode(firstPart, streamOpts);
    expect(firstText === "", "split first part");
    let finalOpts = new TextDecodeOptions();
    finalOpts.stream = false;
    let finalText = split.decode(secondPart, finalOpts);
    expect(finalText === "\u20AC", "split final");

    console.log("text invalid ok");
}
