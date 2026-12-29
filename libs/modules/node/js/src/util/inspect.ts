import {
    HostResolvedOptions,
    inspectBytes as jsInspectBytes,
    inspectNumbers as jsInspectNumbers,
    inspectText as jsInspectText,
    numericField as jsNumericField,
} from "./inspect-host.js";
export { inspectNumber } from "./inspect-host.js";
import type { ResolvedOptions } from "./options";

export function inspectText(value: string, options: ResolvedOptions): string {
    return jsInspectText(value, sendResolvedOptions(options));
}
export function inspectBytes(value: Slice<uint8>, options: ResolvedOptions): string {
    return jsInspectBytes(value, sendResolvedOptions(options));
}
export function inspectNumbers(value: Slice<float64>, options: ResolvedOptions): string {
    return jsInspectNumbers(value, sendResolvedOptions(options));
}

export function numericField(text: string, spec: uint32): float64 {
    return jsNumericField(text, float64(spec));
}

function sendInt32OrNull(item: int32 | null): float64 | null {
    if (item === null) {
        return null;
    }
    return float64(item);
}

function sendResolvedOptions(item: ResolvedOptions): HostResolvedOptions {
    return new HostResolvedOptions(
        item.colors,
        sendInt32OrNull(item.depth),
        item.showHidden,
        item.compact,
        sendInt32OrNull(item.breakLength),
        sendInt32OrNull(item.maxArrayLength),
        sendInt32OrNull(item.maxStringLength),
        item.sorted,
        item.getters,
        item.numericSeparator,
    );
}
