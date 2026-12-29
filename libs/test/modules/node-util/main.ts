import { Map } from "common:collections";
import { isEmpty } from "common:text";
import {
    FormatOptions,
    ParseArgsOption,
    ParseArgsOptionsConfig,
    ParseArgsResult,
    format,
    formatWithOptions,
    inspect,
    parseArgs,
    parseEnv,
    stripVTControlCharacters,
    styleText,
} from "node:util";

export function main(): void {
    if (format("hi %s", "there") !== "hi there") {
        throw new Error("format");
    }
    if (inspect("abc").isEmpty()) {
        throw new Error("inspect");
    }
}

// The checker validates these calls without executing host operations.

function observe<T>(value: T): void {}

function checkFormatOptionsFields(subject: FormatOptions): void {
    observe(subject.colors);
    observe(subject.depth);
    observe(subject.showHidden);
    observe(subject.compact);
    observe(subject.breakLength);
    observe(subject.maxArrayLength);
    observe(subject.maxStringLength);
    observe(subject.sorted);
    observe(subject.getters);
    observe(subject.numericSeparator);
}

function checkFormatOptionsConstruction(): void {
    new FormatOptions();
}

function checkParseArgsOptionFields(subject: ParseArgsOption): void {
    observe(subject.type);
    observe(subject.short);
    observe(subject.multiple);
    observe(subject.default);
}

function checkParseArgsOptionConstruction(type: string): void {
    new ParseArgsOption(type);
}

function checkParseArgsOptionsConfigFields(subject: ParseArgsOptionsConfig): void {
    observe(subject.options);
    observe(subject.allowPositionals);
    observe(subject.strict);
}

function checkParseArgsOptionsConfigConstruction(options: Map<string, ParseArgsOption>): void {
    new ParseArgsOptionsConfig(options);
}

function checkParseArgsResultFields(subject: ParseArgsResult): void {
    observe(subject.values);
    observe(subject.positionals);
}

function checkParseArgsResultConstruction(values: owned<Map<string, string[]>>, positionals: owned<string[]>): void {
    new ParseArgsResult(move(values), move(positionals));
}

function checkParseArgsResultGet(subject: ParseArgsResult, name: string): void {
    subject.get(name);
}
function checkParseArgsResultGetAll(subject: ParseArgsResult, name: string): void {
    subject.getAll(name);
}
function checkFormat(template: string): void {
    format(template);
}

function checkFormatWithOptions(options: FormatOptions, template: string): void {
    formatWithOptions(options, template);
}

function checkInspect(value: string): void {
    inspect(value);
}
function checkParseArgs(config: ParseArgsOptionsConfig, args: Slice<string>): void {
    parseArgs(config, args);
}
function checkParseEnv(content: string): void {
    parseEnv(content);
}
function checkStripVTControlCharacters(text: string): void {
    stripVTControlCharacters(text);
}
function checkStyleText(format: string, text: string): void {
    styleText(format, text);
}
