import { Map } from "common:collections";
import { stripVTControlCharacters as stripVTText } from "util";
import { applyStyle, environmentEntries } from "./codec.js";

export function parseEnv(content: string): Map<string, string> {
    const entries = environmentEntries(content);
    let result = new Map<string, string>();
    for (const entry of entries) {
        result.set(entry.name(), entry.value());
    }
    return move(result);
}

export function stripVTControlCharacters(text: string): string {
    return stripVTText(text);
}

export function styleText(format: string, text: string): string {
    const formats: string[] = [format];
    return applyStyle(formats, text);
}

export function styleText(formats: Slice<string>, text: string): string {
    return applyStyle(formats, text);
}
