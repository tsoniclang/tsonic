import {
    FormatOptions,
    formatParts,
    formatWithOptionsParts,
    inspectBytesValue,
    inspectNumbersValue,
    inspectTextValue
} from "./util/format";
import {
    parseArgs as parseArgsText,
    ParseArgsOptionsConfig,
    ParseArgsResult
} from "./util/args";
export { FormatOptions } from "./util/format";
export { ParseArgsOption, ParseArgsOptionsConfig, ParseArgsResult } from "./util/args";
export {
    parseEnv,
    stripVTControlCharacters,
    styleText,
    TextDecoder
} from "./util/platform";

export function format(template: string, ...parts: Slice<string>): string {
    return formatParts(template, parts);
}

export function formatWithOptions(options: FormatOptions, template: string, ...parts: Slice<string>): string {
    return formatWithOptionsParts(options, template, parts);
}

export function inspect(value: string): string {
    return inspectTextValue(value, new FormatOptions());
}

export function inspect(value: string, options: FormatOptions): string {
    return inspectTextValue(value, options);
}

export function inspect(value: Slice<uint8>): string {
    return inspectBytesValue(value, new FormatOptions());
}

export function inspect(value: Slice<uint8>, options: FormatOptions): string {
    return inspectBytesValue(value, options);
}

export function inspect(value: Slice<float64>): string {
    return inspectNumbersValue(value, new FormatOptions());
}

export function inspect(value: Slice<float64>, options: FormatOptions): string {
    return inspectNumbersValue(value, options);
}

export function parseArgs(config: ParseArgsOptionsConfig, args: Slice<string>): ParseArgsResult {
    return parseArgsText(config, args);
}
