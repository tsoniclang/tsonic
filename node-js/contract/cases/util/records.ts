import {
    FormatOptions,
    inspect,
    isDeepStrictEqual,
    ParseArgsOption,
    ParseArgsOptionsConfig,
    ParseArgsResult,
    TextDecoder,
    TextEncodeIntoResult,
    TextEncoder
} from "node:util";
import { stdout } from "node:process";

function check(condition: boolean, label: string): void {
    if (!condition) throw new Error(label);
}

function expectAt(items: Slice<string>, index: uint32, expected: string, label: string): void {
    check(index < items.count, label + ".count");
    check(items[index] === expected, label + ".value");
}

function decoderChecks(): void {
    let decoder = new TextDecoder(null, null, null);
    check(decoder.encoding === "utf-8", "decoder.encoding");
    check(decoder.fatal === false, "decoder.fatal");
    check(decoder.ignoreBOM === false, "decoder.ignoreBOM");
    check(decoder.decode() === "", "decoder.empty");
    const hi: uint8[] = [104, 105];
    check(decoder.decode(hi) === "hi", "decoder.bytes");
    let streaming = new TextDecoder("utf-8", null, null);
    const head: uint8[] = [226, 130];
    const tail: uint8[] = [172];
    check(streaming.decode(head, true) === "", "decoder.stream.head");
    check(streaming.decode(tail, false) === "€", "decoder.stream.tail");
}

function encoderChecks(): void {
    const encoder = new TextEncoder();
    check(encoder.encoding === "utf-8", "encoder.encoding");
    const encoded = encoder.encode("hi");
    const expected: uint8[] = [104, 105];
    check(isDeepStrictEqual(encoded, expected), "encoder.bytes");
    let destination: uint8[] = [0, 0];
    const into = encoder.encodeInto("hi", destination);
    check(into.read === 2, "encodeInto.read");
    check(into.written === 2, "encodeInto.written");
    check(destination[0] === 104 && destination[1] === 105, "encodeInto.bytes");
    const made = new TextEncodeIntoResult(3, 4);
    check(made.read === 3, "TextEncodeIntoResult.read");
    check(made.written === 4, "TextEncodeIntoResult.written");
}

function equalityChecks(): void {
    check(isDeepStrictEqual("same", "same"), "equal.string");
    check(!isDeepStrictEqual("a", "b"), "unequal.string");
    const a: uint8[] = [1, 2, 3];
    const b: uint8[] = [1, 2, 3];
    const c: uint8[] = [1, 2, 4];
    check(isDeepStrictEqual(a, b), "equal.bytes");
    check(!isDeepStrictEqual(a, c), "unequal.bytes");
}

function formatChecks(): void {
    let opts = new FormatOptions();
    opts.breakLength = 80;
    opts.compact = true;
    opts.getters = false;
    opts.sorted = true;
    check((opts.breakLength ?? -1) === 80, "FormatOptions.breakLength");
    check((opts.compact ?? false) === true, "FormatOptions.compact");
    check((opts.getters ?? true) === false, "FormatOptions.getters");
    check((opts.sorted ?? false) === true, "FormatOptions.sorted");
    const inspected = inspect("hi", opts);
    check(inspected !== "", "FormatOptions.inspect");
}

function parseChecks(): void {
    let option = new ParseArgsOption("boolean");
    option.short = "v";
    check(option.type === "boolean", "ParseArgsOption.type");
    let options = new Map<string, ParseArgsOption>();
    options.set("verbose", option);
    const config = new ParseArgsOptionsConfig(options);
    check(config.options.has("verbose"), "ParseArgsOptionsConfig.options.has");
    const stored = config.options.get("verbose");
    check(stored !== null, "ParseArgsOptionsConfig.options.null");
    if (stored !== null) {
        check(stored.type === "boolean", "ParseArgsOptionsConfig.options.type");
    }
    let values = new Map<string, string[]>();
    let modes: string[] = ["fast", "slow"];
    values.set("mode", move(modes));
    let positionals: string[] = ["file.txt", "--literal"];
    const result = new ParseArgsResult(move(values), move(positionals));
    check(result.values.has("mode"), "ParseArgsResult.values.has");
    const modeItems = result.values.get("mode");
    check(modeItems !== null, "ParseArgsResult.values.null");
    if (modeItems !== null) {
        check(modeItems.count === 2, "ParseArgsResult.values.count");
        expectAt(modeItems, 0, "fast", "ParseArgsResult.values[0]");
        expectAt(modeItems, 1, "slow", "ParseArgsResult.values[1]");
    }
    check(result.positionals.count === 2, "ParseArgsResult.positionals.count");
    expectAt(result.positionals, 0, "file.txt", "ParseArgsResult.positionals[0]");
    expectAt(result.positionals, 1, "--literal", "ParseArgsResult.positionals[1]");
}

export function main(): void {
    decoderChecks();
    encoderChecks();
    equalityChecks();
    formatChecks();
    parseChecks();
    stdout().write("util records ok\n");
}
