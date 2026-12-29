import { join, split } from "common:text";
import {
    FormatOptions,
    formatParts,
    formatWithOptionsParts,
    inspectTextValue
} from "../util/format";

export function formatConsoleParts(template: string, parts: Slice<string>, colors: boolean): string {
    if (!colors) {
        return formatParts(template, parts);
    }
    let options = new FormatOptions();
    options.colors = true;
    return formatWithOptionsParts(options, template, parts);
}

export function inspectConsoleText(value: string, colors: boolean): string {
    let options = new FormatOptions();
    options.colors = colors;
    return inspectTextValue(value, options);
}

export function indentConsoleText(text: string, indent: uint32): string {
    if (indent === 0) {
        return text;
    }
    let pieces: string[] = [];
    for (let i: uint32 = 0; i < indent; i += 1) {
        pieces.push("  ");
    }
    const prefix = pieces.join("");
    return prefix + text.split("\n").join("\n" + prefix);
}

export function formatConsoleMilliseconds(value: float64): string {
    const total = int64(value * 1000.0 + 0.5);
    const whole = total / int64(1000);
    const fractionValue = total % int64(1000);
    const hundreds = fractionValue / int64(100);
    const tens = fractionValue / int64(10) % int64(10);
    const units = fractionValue % int64(10);
    const fraction = `${hundreds}${tens}${units}`;
    return `${whole}.${fraction}ms`;
}
