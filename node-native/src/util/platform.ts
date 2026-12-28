import { applyStyle } from "./terminal";

export { TextDecoder } from "./codec";
export { parseEnv } from "./env";
export { stripVTControlCharacters } from "./terminal";

export function styleText(format: string, text: string): string {
    const formats: string[] = [format];
    return applyStyle(formats, text);
}

export function styleText(formats: Slice<string>, text: string): string {
    return applyStyle(formats, text);
}
