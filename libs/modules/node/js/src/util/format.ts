import { code as textCode, next as textNext, Position, end as textEnd, join, slice, start } from "common:text";
import { FormatOptions, resolveOptions } from "./options";
import type { ResolvedOptions } from "./options";
import { inspectBytes, inspectNumber, inspectNumbers, inspectText, numericField } from "./inspect";
export { FormatOptions } from "./options";

export function formatParts(template: string, parts: Slice<string>): string {
    return formatWithOptionsParts(new FormatOptions(), template, parts);
}

export function formatWithOptionsParts(options: FormatOptions, template: string, parts: Slice<string>): string {
    const resolved = resolveOptions(options);
    if (parts.len() === 0) {
        return template;
    }
    let out: string[] = [];
    const end = template.textEnd();
    let pos: Position = template.start();
    let literalStart: Position = template.start();
    let argIndex: uint32 = 0;
    while (true) {
        const code = template.textCode(pos);
        if (code === null) {
            break;
        }
        const next = template.textNext(pos) ?? end;
        if (code === 37) {
            const spec = template.textCode(next);
            if (spec !== null && (spec === 37 || (isPlaceholder(spec) && argIndex < parts.len()))) {
                if (literalStart.compare(pos) < 0) {
                    out.push(template.slice(literalStart, pos));
                }
                if (spec === 37) {
                    out.push("%");
                } else {
                    out.push(formatPart(resolved, spec, parts[argIndex]));
                    argIndex += 1;
                }
                pos = template.textNext(next) ?? end;
                literalStart = pos;
                continue;
            }
        }
        pos = next;
    }
    if (literalStart.compare(end) < 0) {
        out.push(template.slice(literalStart, end));
    }
    while (argIndex < parts.len()) {
        out.push(" ");
        out.push(parts[argIndex]);
        argIndex += 1;
    }
    return out.join("");
}

export function inspectTextValue(value: string, options: FormatOptions): string {
    return inspectText(value, resolveOptions(options));
}

export function inspectBytesValue(value: Slice<uint8>, options: FormatOptions): string {
    return inspectBytes(value, resolveOptions(options));
}

export function inspectNumbersValue(value: Slice<float64>, options: FormatOptions): string {
    return inspectNumbers(value, resolveOptions(options));
}

function formatPart(resolved: ResolvedOptions, spec: uint32, part: string): string {
    if (spec === 115) {
        return part;
    }
    if (spec === 100 || spec === 102 || spec === 105) {
        const value = numericField(part, spec);
        return inspectNumber(value, resolved.numericSeparator ?? false);
    }
    return inspectText(part, resolved);
}

function isPlaceholder(code: uint32): boolean {
    return code === 115 || code === 100 || code === 105 || code === 102 || code === 111 || code === 79;
}
