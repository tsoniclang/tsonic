import stream from "stream";

export function hostGetDefaultHighWaterMark(objectMode) {
    const value = stream.getDefaultHighWaterMark(objectMode);
    if (!Number.isInteger(value) || value < 0 || value > 4294967295) {
        throw new Error("ERR_OUT_OF_RANGE: The high-water mark is out of range");
    }
    return value;
}

export function hostSetDefaultHighWaterMark(objectMode, value) {
    stream.setDefaultHighWaterMark(objectMode, value);
}
