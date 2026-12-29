import { coded, premature, waitCompletion, writeFailure } from "../events/transport.mjs";
import { abortError } from "./base-native.mjs";

function send(stream, data, end) {
    return new Promise((resolve, reject) => {
        if (stream.errored) {
            throw coded(stream.errored);
        }
        if (stream.aborted) {
            throw abortError();
        }
        if (stream.destroyed) {
            throw premature();
        }
        if (stream.writableEnded) {
            throw new Error(
                end ? "ERR_STREAM_ALREADY_FINISHED: already ended" : "ERR_STREAM_WRITE_AFTER_END: write after end",
            );
        }
        function done(error) {
            stream.off("error", failed);
            stream.off("close", closed);
            stream.off("abort", aborted);
            if (error) {
                reject(writeFailure(stream, error));
            } else {
                resolve();
            }
        }
        function failed(error) {
            done(error);
        }
        function closed() {
            done(stream.errored ?? premature());
        }
        function aborted() {
            done(abortError());
        }
        stream.on("error", failed);
        stream.on("close", closed);
        stream.on("abort", aborted);
        try {
            if (end) {
                stream.end(data, done);
            } else {
                stream.write(data, done);
            }
        } catch (error) {
            done(error);
        }
    });
}

export function sendBytes(stream, data, end) {
    return send(stream, data, end);
}
export function sendText(stream, data, end) {
    return send(stream, data, end);
}
export function endOutgoing(stream) {
    return send(stream, undefined, true);
}

export function finishedOutgoing(stream) {
    return waitCompletion(stream, true);
}
export function finishedMessage(stream) {
    return waitCompletion(stream);
}
