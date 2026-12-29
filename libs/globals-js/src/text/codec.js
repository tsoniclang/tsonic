export function nativeCreateTextDecoder(label, fatal, ignoreBOM) {
    try {
        return new TextDecoder(label, { fatal, ignoreBOM });
    } catch (error) {
        throw new Error("ERR_INVALID_ARG_VALUE: " + error.message);
    }
}

function decode(decoder, input, stream) {
    try {
        return decoder.decode(input, { stream });
    } catch (error) {
        throw new Error("ERR_ENCODING_INVALID: " + error.message);
    }
}

export function nativeDecode(decoder) {
    return decode(decoder, undefined, false);
}

export function nativeDecodeInput(decoder, input, stream) {
    return decode(decoder, input, stream);
}
