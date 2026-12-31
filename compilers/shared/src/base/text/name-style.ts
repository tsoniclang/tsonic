import type { uint32 } from "../../platform/core.js";
import { scalarAt } from "../../platform/strings.js";
import { unitWidth } from "../../platform/text.js";
import { appendScalar, createText, finishText } from "../../platform/unicode.js";

function lower(value: uint32): boolean {
    return value >= 0x61 && value <= 0x7a;
}

function upper(value: uint32): boolean {
    return value >= 0x41 && value <= 0x5a;
}

function digit(value: uint32): boolean {
    return value >= 0x30 && value <= 0x39;
}

function format(text: string, snake: boolean, capital: boolean): string {
    let output = createText();
    let position: uint32 = 0;
    let previous: uint32 = 0;
    let capitals: uint32 = 0;
    let leading = true;
    let started = false;
    while (true) {
        const value = scalarAt(text, position);
        if (value === null) {
            break;
        }
        position += unitWidth(value);
        if (leading && value === 0x5f) {
            appendScalar(output, value);
            continue;
        }
        leading = false;
        if (value < 0x80 && !upper(value) && !lower(value) && !digit(value)) {
            previous = 0;
            capitals = 0;
            continue;
        }
        let acronym = false;
        if (upper(value) && capitals > 0) {
            const next = scalarAt(text, position);
            acronym = next !== null && lower(next);
        }
        const first = previous === 0 || acronym || (upper(value) && (lower(previous) || digit(previous)));
        // Keep the B in BTree together with Tree only when there was no separator.
        if (snake && started && first && !(acronym && capitals === 1)) {
            appendScalar(output, 0x5f);
        }
        const high = snake ? capital : first && (capital || started);
        if (high && lower(value)) {
            appendScalar(output, value - 0x20);
        } else if (!high && upper(value)) {
            appendScalar(output, value + 0x20);
        } else {
            appendScalar(output, value);
        }
        started = true;
        previous = value;
        capitals = upper(value) ? capitals + 1 : 0;
    }
    return finishText(output);
}

export function pascalCase(text: string): string {
    return format(text, false, true);
}

export function camelCase(text: string): string {
    return format(text, false, false);
}

export function snakeCase(text: string): string {
    return format(text, true, false);
}

export function upperSnakeCase(text: string): string {
    return format(text, true, true);
}
