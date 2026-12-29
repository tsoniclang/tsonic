import { TextDecoder, TextDecoderOptions } from "js:text";
import { console } from "js:console";

function expect(condition: boolean, message: string): void {
    if (!condition) {
        throw new Error(message);
    }
}

export function main(): void {
    let d0 = new TextDecoder();
    expect(d0.encoding === "utf-8", "default encoding");
    expect(d0.fatal === false, "default fatal");
    expect(d0.ignoreBOM === false, "default ignoreBOM");

    let opts = new TextDecoderOptions();
    expect(opts.fatal === null, "options fatal default");
    expect(opts.ignoreBOM === null, "options ignoreBOM default");
    let defaults = new TextDecoder("utf-8", opts);
    expect(!defaults.fatal && !defaults.ignoreBOM, "nullable defaults");
    const invalid: uint8[] = [0xef, 0xbb, 0xbf, 0xff];
    expect(defaults.decode(invalid) === "�", "replace invalid bytes after the BOM");
    opts.fatal = true;
    opts.ignoreBOM = true;
    expect((opts.fatal ?? false), "options fatal set");
    expect((opts.ignoreBOM ?? false), "options ignoreBOM set");

    let d1 = new TextDecoder("utf-8", opts);
    expect(d1.encoding === "utf-8", "supplied encoding");
    expect(d1.fatal === true, "supplied fatal");
    expect(d1.ignoreBOM === true, "supplied ignoreBOM");

    const plain: uint8[] = [0x41];
    expect(d0.decode(plain) === "A", "decode without BOM default");
    expect(d1.decode(plain) === "A", "decode without BOM supplied");

    const bom: uint8[] = [0xEF, 0xBB, 0xBF, 0x41];
    expect(d0.decode(bom) === "A", "decode strips BOM by default");
    expect(d1.decode(bom) === "\uFEFFA", "decode keeps BOM when ignoreBOM");

    let le = new TextDecoder("utf-16le");
    let be = new TextDecoder("utf-16be");
    let legacy = new TextDecoder("windows-1252");
    const little: uint8[] = [0xac, 0x20];
    const big: uint8[] = [0x20, 0xac];
    const single: uint8[] = [0x80];
    expect(le.decode(little) === "€", "little endian");
    expect(be.decode(big) === "€", "big endian");
    expect(legacy.decode(single) === "€", "windows-1252");
    console.log("text decoder-properties ok");
}
