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
