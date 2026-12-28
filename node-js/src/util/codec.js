import { coded } from "../events/transport.mjs";
import { parseEnv, styleText } from "util";

export function applyStyle(names, text) {
    try { return styleText(names, text, { validateStream: false }); }
    catch (error) { throw coded(error); }
}

export function environmentEntries(content) {
    return Object.entries(parseEnv(content)).map(([name, value]) => ({ name, value }));
}

export function nativeCreateTextDecoder(label, fatal, ignoreBOM) {
    try {
        return new TextDecoder(label, { fatal: fatal, ignoreBOM: ignoreBOM });
    } catch (error) {
        throw coded(error);
    }
}

export function nativeDecode(decoder) {
    try {
        return decoder.decode();
    } catch (error) {
        throw coded(error);
    }
}

export function nativeDecodeInput(decoder, input, stream) {
    try {
        return decoder.decode(input, { stream: stream });
    } catch (error) {
        throw coded(error);
    }
}
