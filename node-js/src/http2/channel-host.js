import { coded, subscribe } from "../events/transport.mjs";
import { headerObject, headersToArrays } from "../http/base-native.mjs";
export { finishedSocket as finishedStream } from "../net/host.js";

export function respond(stream, names, values, endStream, waitForTrailers) {
    try {
        const headers = headerObject(names, values);
        const options = { endStream: endStream };
        if (waitForTrailers !== null) {
            options.waitForTrailers = waitForTrailers;
        }
        stream.respond(headers, options);
    } catch (error) {
        throw coded(error);
    }
}

export function additionalHeaders(stream, names, values) {
    try {
        stream.additionalHeaders(headerObject(names, values));
    } catch (error) {
        throw coded(error);
    }
}

export function sendTrailers(stream, names, values) {
    try {
        stream.sendTrailers(headerObject(names, values));
    } catch (error) {
        throw coded(error);
    }
}

export function http2Stream(stream) {
    return stream;
}

export function closeStreamWithCode(stream, code) {
    if (!stream.closed && !stream.destroyed) stream.close(code);
}

export function setStreamTimeout(stream, milliseconds) {
    stream.setTimeout(milliseconds);
}

export function streamId(stream) {
    return stream.id ?? 0;
}

export function streamClosed(stream) { return stream.closed === true; }
export function streamDestroyed(stream) { return stream.destroyed === true; }

export function onStreamResponse(stream, sink) { return subscribe(stream, "response", sink, (call, headers) => call(headersToArrays(headers))); }
export function onStreamTrailers(stream, sink) { return subscribe(stream, "trailers", sink, (call, trailers) => call(headersToArrays(trailers))); }
export function onStreamWantTrailers(stream, sink) { return subscribe(stream, "wantTrailers", sink); }
export function onStreamTimeout(stream, sink) { return subscribe(stream, "timeout", sink); }
export function onStreamError(stream, sink) { return subscribe(stream, "error", sink, (call, error) => call(coded(error))); }
export function onStreamClose(stream, sink) { return subscribe(stream, "close", sink); }
