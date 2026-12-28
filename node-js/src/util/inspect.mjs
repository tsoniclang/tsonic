import { inspect } from "util";

function selected(options) {
    const result = {};
    for (const [key, value] of Object.entries(options)) {
        if (value !== null) result[key] = value;
    }
    return result;
}

export function inspectText(value, options) {
    return inspect(value, selected(options));
}

export function inspectBytes(bytes, options) {
    // A Buffer or a view of a larger allocation still denotes just this slice.
    const view = new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const partial = view.byteOffset !== 0 || view.byteLength !== view.buffer.byteLength;
    return inspect(options.showHidden && partial ? view.slice() : view, selected(options));
}

export function inspectNumbers({ data, start, count }, options) {
    const values = start === 0 && count === data.length ? data : data.slice(start, start + count);
    return inspect(values, selected(options));
}

export function inspectNumber(value, numericSeparator) {
    return inspect(value, { numericSeparator });
}

export function numericField(text, spec) {
    if (spec === 105) return Number.parseInt(text);
    if (spec === 102) return Number.parseFloat(text);
    return Number(text);
}
