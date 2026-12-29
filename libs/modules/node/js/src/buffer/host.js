import { constants, transcode } from "node:buffer";

export function transcodeBytes(source, from, to) {
    try {
        return transcode(source, from, to);
    } catch (error) {
        throw new Error(error.code + ": " + error.message);
    }
}
export function maxLengthNative() {
    return String(constants.MAX_LENGTH);
}
