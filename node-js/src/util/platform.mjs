import { coded } from "../events/transport.mjs";
import { parseEnv, styleText } from "util";

export function applyStyle({ data, start, count }, text) {
    const names = start === 0 && count === data.length ? data : data.slice(start, start + count);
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

export function nativeDecoderEncoding(decoder) {
    return decoder.encoding;
}

export function nativeDecoderFatal(decoder) {
    return decoder.fatal;
}

export function nativeDecoderIgnoreBOM(decoder) {
    return decoder.ignoreBOM;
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

export function nativeEncode(text) {
    return new TextEncoder().encode(text);
}

export function nativeEncodeInto(text, destination) {
    const counts = new TextEncoder().encodeInto(text, destination);
    return { read: counts.read, written: counts.written };
}
