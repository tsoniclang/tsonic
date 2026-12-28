import { StringDecoder } from "string_decoder";

export function createDecoder(encoding) {
    try {
        return new StringDecoder(encoding);
    } catch (error) {
        throw new Error(error.code + ": " + error.message);
    }
}

export function decoderWrite(decoder, data) {
    return decoder.write(data);
}

export function decoderEnd(decoder) {
    return decoder.end();
}

export function decoderEndWith(decoder, data) {
    return decoder.end(data);
}
